import { randomBytes } from "node:crypto";
import type { IncomingMessage, RequestListener, RequestOptions } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { sendWebhook, verifyWebhook, type WebhookDelivery } from "../src/infrastructure/webhook/index.ts";

interface FixtureAddress
{
  readonly address: string;
}
interface FixtureState
{
  addresses: Promise<readonly FixtureAddress[]>;
  readonly connections: RequestOptions[];
  port: number;
}
interface ReceivedNotice
{
  readonly method: string | undefined;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

const fixture = vi.hoisted((): FixtureState => ({
  addresses: Promise.resolve([]),
  connections: [],
  port: 0,
}));
vi.mock("node:dns/promises", () => ({ lookup: () => fixture.addresses }));
/** The public address becomes the local server, without TLS, and every connection asked for is kept. */
vi.mock("node:https", async () =>
{
  const { request } = await import("node:http");
  return {
    default: {
      request: (options: RequestOptions, answered: (response: IncomingMessage) => void) =>
      {
        fixture.connections.push(options);
        return request({ ...options, hostname: "127.0.0.1", port: fixture.port }, answered);
      },
    },
  };
});

const id = "0199a000-0000-7000-8000-000000000107";
const body = JSON.stringify({ id, text: "Amanhã às 9" });
const secret = `whsec_${randomBytes(32).toString("base64")}`;
const received: ReceivedNotice[] = [];
let answer: RequestListener = (_request, response) => response.end();

const server = createServer((request, response) =>
{
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () =>
  {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(request.headers)) headers[name] = String(value);
    received.push({
      method: request.method,
      headers,
      body: Buffer.concat(chunks).toString("utf8"),
    });
    answer(request, response);
  });
});

function isPort(address: AddressInfo | string | null): address is AddressInfo
{
  return typeof address === "object" && address !== null;
}

function send(url = "https://receiver.example/hooks?from=runtime"): Promise<WebhookDelivery>
{
  return sendWebhook({ url, id, body, secrets: [secret] });
}

beforeAll(async () =>
{
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!isPort(address)) throw new Error("The local server has no port");
  fixture.port = address.port;
});

afterAll(() =>
{
  server.closeAllConnections();
  server.close();
});

beforeEach(() =>
{
  vi.useRealTimers();
  fixture.addresses = Promise.resolve([{ address: "8.8.8.8" }]);
  fixture.connections.length = 0;
  received.length = 0;
  answer = (_request, response) => response.end();
});

it("delivers a signed notice, connecting to the address that was checked", async () =>
{
  expect(await send()).toEqual({ failure: null, status: 200 });
  const [notice] = received;
  if (notice === undefined) throw new Error("Nothing arrived");
  expect(notice.method).toBe("POST");
  expect(notice.headers["content-type"]).toBe("application/json");
  expect(verifyWebhook({ headers: notice.headers, body: notice.body, secret })).toEqual(JSON.parse(body));
  expect(fixture.connections).toHaveLength(1);
  expect(fixture.connections[0]).toMatchObject({
    hostname: "8.8.8.8",
    port: 443,
    path: "/hooks?from=runtime",
    servername: "receiver.example",
    headers: { host: "receiver.example" },
    agent: false,
  });
});

it.each([204, 299])("takes %i as delivered", async (status) =>
{
  answer = (_request, response) => response.writeHead(status).end();
  expect(await send()).toEqual({ failure: null, status });
});

it.each([400, 410, 500, 503])("takes %i as not delivered", async (status) =>
{
  answer = (_request, response) => response.writeHead(status).end("details");
  expect(await send()).toEqual({ failure: "HTTP_ERROR", status });
});

it("does not follow a redirect", async () =>
{
  answer = (_request, response) => response.writeHead(307, { location: "https://127.0.0.1/internal" }).end();
  expect(await send()).toEqual({ failure: "HTTP_ERROR", status: 307 });
  expect(fixture.connections).toHaveLength(1);
});

it.each([
  "http://receiver.example/",
  "https://127.0.0.1/",
  "https://[::1]/",
  "https://[::ffff:10.0.0.1]/",
  "https://2130706433/",
  "https://user:password@receiver.example/",
])("connects to nothing for %s", async (url) =>
{
  expect(await send(url)).toEqual({ failure: "BLOCKED", status: null });
  expect(fixture.connections).toHaveLength(0);
});

it.each([
  [["10.43.0.1"]],
  [["8.8.8.8", "10.43.0.1"]],
  [["::ffff:192.168.0.1"]],
  [[]],
])("connects to nothing when the name resolves to %j", async (addresses) =>
{
  fixture.addresses = Promise.resolve(addresses.map((address) => ({ address })));
  expect(await send()).toEqual({ failure: "BLOCKED", status: null });
  expect(fixture.connections).toHaveLength(0);
});

it("reports a name that does not resolve and a connection that breaks", async () =>
{
  fixture.addresses = Promise.reject(new Error("ENOTFOUND"));
  expect(await send()).toEqual({ failure: "NETWORK_ERROR", status: null });
  fixture.addresses = Promise.resolve([{ address: "8.8.8.8" }]);
  answer = (request) => request.socket.destroy();
  expect(await send()).toEqual({ failure: "NETWORK_ERROR", status: null });
});

it("gives up after 15 seconds without an answer, and closes the connection", async () =>
{
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const closed = new Promise<void>((resolve) =>
  {
    answer = (request) =>
    {
      request.socket.on("close", () => resolve());
      vi.advanceTimersByTime(14_999);
      expect(request.socket.destroyed).toBe(false);
      vi.advanceTimersByTime(1);
    };
  });
  expect(await send()).toEqual({ failure: "TIMEOUT", status: null });
  await closed;
});

it("does not connect when the name resolves too late", async () =>
{
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let resolveName: (addresses: readonly FixtureAddress[]) => void = () => undefined;
  fixture.addresses = new Promise((resolve) =>
  {
    resolveName = resolve;
  });
  const sending = send();
  vi.advanceTimersByTime(15_000);
  expect(await sending).toEqual({ failure: "TIMEOUT", status: null });
  resolveName([{ address: "8.8.8.8" }]);
  await new Promise((resolve) => setImmediate(resolve));
  expect(fixture.connections).toHaveLength(0);
});
