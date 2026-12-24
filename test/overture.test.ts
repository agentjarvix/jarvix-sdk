import { parquetReadObjects } from "hyparquet";
import { parquetWriteBuffer } from "hyparquet-writer";
import { beforeEach, describe, expect, it } from "vitest";
import {
  compareOvertureReleases,
  listValue,
  nullableText,
  numberValue,
  objectValue,
  type OvertureAsset,
  OvertureImportError,
  OvertureReader,
  positionValue,
  textValue,
} from "../src/infrastructure/overture/index.ts";

const catalogUrl = "https://catalog.test/catalog.json";
const etag = "\"fixture\"";

/** Exposes what a project's own reader inherits. */
class FixtureReader extends OvertureReader
{
  async identity(url: string): Promise<OvertureAsset>
  {
    return await this.asset(url, null);
  }

  async rows(asset: OvertureAsset, signal?: AbortSignal): Promise<readonly Record<string, unknown>[]>
  {
    const { file, metadata } = await this.parquet(asset, signal);
    return await parquetReadObjects({ file, metadata });
  }

  async columnNames(asset: OvertureAsset): Promise<readonly string[]>
  {
    return (await this.parquet(asset)).columns.map((column) => column.element.name);
  }

  async bytes(asset: OvertureAsset, start: number, end?: number): Promise<ArrayBuffer>
  {
    return await this.parquetFile(asset).slice(start, end);
  }
}

const parquet = Buffer.from(parquetWriteBuffer({
  columnData: [
    { name: "id", type: "STRING", data: ["first", "second", "third"] },
    { name: "rank", type: "INT32", data: [1, 2, 3] },
  ],
  rowGroupSize: 2,
}));

function parquetAsset(name = "part"): OvertureAsset
{
  return { url: `https://files.test/${name}.parquet`, size: parquet.length, etag, bbox: null };
}

let requests: string[] = [];

/** A file server that accepts only bounded ranges pinned to the file's ETag. */
function serveParquet(input: string | URL | Request, options?: RequestInit): Promise<Response>
{
  options?.signal?.throwIfAborted();
  const url = input instanceof Request ? input.url : String(input);
  const headers = new Headers(options?.headers);
  const range = /^bytes=(\d+)-(\d+)$/u.exec(headers.get("range") ?? "");
  requests.push(`${url} ${headers.get("range") ?? ""}`);
  if (headers.get("if-match") !== etag) return Promise.resolve(new Response(null, { status: 412 }));
  if (range === null) throw new Error("Expected a bounded range");
  const start = Number(range[1]);
  const end = Number(range[2]);
  return Promise.resolve(
    new Response(new Uint8Array(parquet.subarray(start, end + 1)), {
      status: 206,
      headers: { etag, "content-range": `bytes ${String(start)}-${String(end)}/${String(parquet.length)}` },
    }),
  );
}

type ResponseChange = (response: Response) => Promise<Response>;

function readerWith(change: ResponseChange): FixtureReader
{
  return new FixtureReader(async (input, options) => await change(await serveParquet(input, options)));
}

function readerAnswering(answer: () => Response): FixtureReader
{
  return new FixtureReader(() => Promise.resolve(answer()));
}

beforeEach(() =>
{
  requests = [];
});

describe("the catalog", () =>
{
  it("lists its releases in order, with the revision compared as a number", async () =>
  {
    const release = (name: string) => ({ rel: "child", href: `https://catalog.test/${name}/catalog.json` });
    const reader = readerAnswering(() =>
      Response.json({
        latest: "2026-09-23.10",
        links: [
          { rel: "root", href: catalogUrl },
          release("2026-09-23.10"),
          release("2026-10-21.0"),
          release("2026-09-23.2"),
        ],
      })
    );
    expect(await reader.releases(catalogUrl)).toEqual(["2026-09-23.2", "2026-09-23.10", "2026-10-21.0"]);
  });

  it("compares releases by date, then by revision", () =>
  {
    expect(compareOvertureReleases("2026-09-23.2", "2026-09-23.10")).toBeLessThan(0);
    expect(compareOvertureReleases("2026-10-21.0", "2026-09-23.10")).toBeGreaterThan(0);
    expect(compareOvertureReleases("2026-10-21.0", "2026-10-21.0")).toBe(0);
  });

  it("refuses a release name it does not know", async () =>
  {
    const reader = readerAnswering(() =>
      Response.json({
        latest: "x",
        links: [{ rel: "child", href: "https://catalog.test/next/catalog.json" }],
      })
    );
    await expect(reader.releases(catalogUrl)).rejects.toMatchObject({
      code: "OVERTURE_RELEASE_INVALID",
      retryable: false,
    });
  });

  it("refuses an answer that is not JSON", async () =>
  {
    await expect(readerAnswering(() => new Response("<html>")).releases(catalogUrl))
      .rejects.toMatchObject({ code: "OVERTURE_JSON_INVALID", retryable: false });
  });

  it.each([[404, false], [429, true], [500, true], [503, true]])(
    "reports the status %i, with retryable %s",
    async (status, retryable) =>
    {
      await expect(readerAnswering(() => new Response(null, { status })).releases(catalogUrl))
        .rejects.toMatchObject({ code: `OVERTURE_HTTP_${String(status)}`, retryable });
    },
  );

  it("reports a failed connection as a retryable outage", async () =>
  {
    const reader = new FixtureReader(() => Promise.reject(new TypeError("fetch failed")));
    await expect(reader.releases(catalogUrl))
      .rejects.toMatchObject({ code: "OVERTURE_SOURCE_UNAVAILABLE", retryable: true });
  });

  it("cancels a request in progress with the caller's own reason", async () =>
  {
    const controller = new AbortController();
    const reader = new FixtureReader((_input, options) =>
      new Promise((_resolve, reject) =>
        options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true })
      )
    );
    const result = expect(reader.releases(catalogUrl, controller.signal)).rejects.toThrow("shutdown");
    controller.abort(new Error("shutdown"));
    await result;
  });
});

describe("the identity of a file", () =>
{
  it("is its size and its strong ETag", async () =>
  {
    const reader = readerAnswering(() => new Response(null, { headers: { "content-length": "100", etag } }));
    expect(await reader.identity("https://files.test/part.parquet"))
      .toEqual({ url: "https://files.test/part.parquet", size: 100, etag, bbox: null });
  });

  it.each<Record<string, string>>([
    { "content-length": "100" },
    { "content-length": "100", etag: "W/\"weak\"" },
    { "content-length": "8", etag },
    { etag },
  ])("is refused with the headers %j", async (headers) =>
  {
    await expect(
      readerAnswering(() => new Response(null, { headers })).identity("https://files.test/part.parquet"),
    )
      .rejects.toMatchObject({ code: "OVERTURE_ASSET_IDENTITY_INVALID" });
  });
});

describe("a Parquet file", () =>
{
  it("is read across its row groups through ranges pinned to its ETag", async () =>
  {
    const reader = new FixtureReader(serveParquet);
    expect(await reader.rows(parquetAsset()))
      .toEqual([{ id: "first", rank: 1 }, { id: "second", rank: 2 }, { id: "third", rank: 3 }]);
    expect(await reader.columnNames(parquetAsset())).toEqual(["id", "rank"]);
  });

  it("has its footer read once while it is among the last four files", async () =>
  {
    const reader = new FixtureReader(serveParquet);
    await reader.columnNames(parquetAsset("a"));
    const footerReads = requests.length;
    await reader.columnNames(parquetAsset("a"));
    expect(requests).toHaveLength(footerReads);
    for (const name of ["b", "c", "d"]) await reader.columnNames(parquetAsset(name));
    // Reading "a" again makes "b" the oldest, so the fifth file takes the place of "b".
    await reader.columnNames(parquetAsset("a"));
    await reader.columnNames(parquetAsset("e"));
    requests = [];
    await reader.columnNames(parquetAsset("a"));
    expect(requests).toEqual([]);
    await reader.columnNames(parquetAsset("b"));
    expect(requests).toHaveLength(footerReads);
  });

  it("is refused when it changed since its identity was read", async () =>
  {
    await expect(new FixtureReader(serveParquet).rows({ ...parquetAsset(), etag: "\"other\"" }))
      .rejects.toMatchObject({ code: "OVERTURE_HTTP_412", retryable: false });
  });

  it.each<[string, Record<string, string>]>([
    ["another ETag", { etag: "\"other\"" }],
    ["another range", { "content-range": "bytes 0-1/2" }],
  ])("is refused when a range answers with %s", async (_difference, changed) =>
  {
    const reader = readerWith(async (response) =>
      new Response(await response.arrayBuffer(), {
        status: 206,
        headers: { ...Object.fromEntries(response.headers), ...changed },
      })
    );
    await expect(reader.rows(parquetAsset()))
      .rejects.toMatchObject({ code: "OVERTURE_RANGE_IDENTITY_CHANGED", retryable: false });
  });

  it("is refused when the server ignores the range", async () =>
  {
    const reader = readerWith(async (response) =>
      new Response(await response.arrayBuffer(), { status: 200, headers: response.headers })
    );
    await expect(reader.rows(parquetAsset()))
      .rejects.toMatchObject({ code: "OVERTURE_RANGE_IDENTITY_CHANGED" });
  });

  it("can be tried again when a range arrives incomplete", async () =>
  {
    const reader = readerWith(async (response) =>
      new Response((await response.arrayBuffer()).slice(1), { status: 206, headers: response.headers })
    );
    await expect(reader.rows(parquetAsset()))
      .rejects.toMatchObject({ code: "OVERTURE_RANGE_TRUNCATED", retryable: true });
  });

  it("can be tried again when a range dies in the middle, and keeps the cause", async () =>
  {
    const cause = new TypeError("terminated");
    const reader = readerWith((response) =>
      Promise.resolve(
        new Response(new ReadableStream({ pull: (controller) => controller.error(cause) }), {
          status: 206,
          headers: response.headers,
        }),
      )
    );
    await expect(reader.rows(parquetAsset()))
      .rejects.toMatchObject({ code: "OVERTURE_SOURCE_UNAVAILABLE", retryable: true, cause });
  });

  it("is refused when it is corrupt, and is not taken for an empty one", async () =>
  {
    const reader = readerWith(async (response) =>
      new Response(new Uint8Array((await response.arrayBuffer()).byteLength), {
        status: 206,
        headers: response.headers,
      })
    );
    await expect(reader.rows(parquetAsset()))
      .rejects.toMatchObject({ code: "OVERTURE_PARQUET_UNSUPPORTED_OR_INVALID", retryable: false });
  });

  it("stops being read when the caller cancels", async () =>
  {
    await expect(
      new FixtureReader(serveParquet).rows(parquetAsset(), AbortSignal.abort(new Error("shutdown"))),
    )
      .rejects.toThrow("shutdown");
  });

  it.each([[-1, 10], [5, 5], [0, parquet.length + 1], [0.5, 10]])(
    "refuses the range from %d to %d without a request",
    async (start, end) =>
    {
      await expect(new FixtureReader(serveParquet).bytes(parquetAsset(), start, end))
        .rejects.toMatchObject({ code: "OVERTURE_RANGE_INVALID" });
      expect(requests).toEqual([]);
    },
  );
});

describe("the values of a record", () =>
{
  it("are returned when they have the expected form", () =>
  {
    expect(objectValue({ id: 1 })).toEqual({ id: 1 });
    expect(listValue([1])).toEqual([1]);
    expect(textValue("São Paulo")).toBe("São Paulo");
    expect(nullableText("São Paulo")).toBe("São Paulo");
    expect(numberValue(0)).toBe(0);
    expect(positionValue([-46.6, -23.5])).toEqual([-46.6, -23.5]);
  });

  it.each([undefined, null, "", "  "])("are absent text for %j", (value) =>
  {
    expect(nullableText(value)).toBeNull();
  });

  it.each<[string, () => unknown]>([
    ["OVERTURE_OBJECT_INVALID", () => objectValue([])],
    ["OVERTURE_OBJECT_INVALID", () => objectValue(null)],
    ["OVERTURE_LIST_INVALID", () => listValue({})],
    ["OVERTURE_TEXT_INVALID", () => textValue(" ")],
    ["OVERTURE_TEXT_INVALID", () => nullableText(1)],
    ["OVERTURE_NUMBER_INVALID", () => numberValue(Number.NaN)],
    ["OVERTURE_NUMBER_INVALID", () => positionValue([1])],
    ["OVERTURE_POINT_INVALID", () => positionValue([1, 2, 3])],
    ["OVERTURE_POINT_INVALID", () => positionValue([181, 0])],
    ["OVERTURE_POINT_INVALID", () => positionValue([0, -91])],
  ])("are refused with %s", (code, read) =>
  {
    expect(read).toThrow(new OvertureImportError(code));
  });
});
