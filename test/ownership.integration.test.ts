import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withPostgreSqlOwnership } from "../src/infrastructure/postgresql/with-postgresql-ownership.ts";
import { urlVariable } from "./support/postgresql-test-service.ts";

const scope = ["service", "daily-load"];
const otherScope = ["service", "weekly-load"];
const firstApplication = "ownership-first";

let first: pg.Pool;
let second: pg.Pool;

interface BackendRow
{
  readonly pid: number;
}

beforeAll(() =>
{
  const connectionString = process.env[urlVariable];
  if (connectionString === undefined) throw new Error(`${urlVariable} is not set`);
  first = new pg.Pool({ connectionString, max: 2, application_name: firstApplication });
  second = new pg.Pool({ connectionString, max: 2 });
});

afterAll(async () =>
{
  await Promise.all([first.end(), second.end()]);
});

describe("the ownership of a run", () =>
{
  it("answers busy, without waiting or running, while another session owns the scope", async () =>
  {
    let competitorRan = false;
    const result = await withPostgreSqlOwnership(first, scope, async () =>
    {
      const competitor = await withPostgreSqlOwnership(second, scope, () =>
      {
        competitorRan = true;
        return Promise.resolve("unexpected");
      });
      expect(competitor).toEqual({ status: "busy" });
      return "original";
    });
    expect(result).toEqual({ status: "executed", value: "original" });
    expect(competitorRan).toBe(false);
    expect(await withPostgreSqlOwnership(second, scope, () => Promise.resolve("next")))
      .toEqual({ status: "executed", value: "next" });
  });

  it("lets different scopes run at the same time", async () =>
  {
    await withPostgreSqlOwnership(first, scope, async () =>
    {
      expect(await withPostgreSqlOwnership(second, otherScope, () => Promise.resolve(1)))
        .toEqual({ status: "executed", value: 1 });
      // The parts of a scope are compared one by one, not joined.
      expect(await withPostgreSqlOwnership(second, [scope.join("")], () => Promise.resolve(2)))
        .toEqual({ status: "executed", value: 2 });
    });
  });

  it("owns the additional scopes too, and frees all of them when one is busy", async () =>
  {
    await withPostgreSqlOwnership(first, scope, async () =>
    {
      expect(await withPostgreSqlOwnership(second, otherScope, () => Promise.resolve(1), [scope]))
        .toEqual({ status: "busy" });
      expect(await withPostgreSqlOwnership(second, otherScope, () => Promise.resolve(2)))
        .toEqual({ status: "executed", value: 2 });
    }, [["service", "additional"]]);
    await withPostgreSqlOwnership(first, scope, async () =>
    {
      expect(await withPostgreSqlOwnership(second, otherScope, () => Promise.resolve(3)))
        .toEqual({ status: "busy" });
    }, [otherScope]);
  });

  it("frees the scope after the run fails, and keeps the failure", async () =>
  {
    const failure = new Error("The source file is corrupt");
    await expect(withPostgreSqlOwnership(first, scope, () => Promise.reject(failure))).rejects.toBe(failure);
    expect(await withPostgreSqlOwnership(second, scope, () => Promise.resolve("recovered")))
      .toEqual({ status: "executed", value: "recovered" });
  });

  it("aborts the run when its session is lost, and rejects the result it still produces", async () =>
  {
    await expect(withPostgreSqlOwnership(first, scope, async (signal) =>
    {
      const backends = await second.query<BackendRow>(
        "SELECT pid FROM pg_stat_activity WHERE application_name = $1",
        [firstApplication],
      );
      expect(backends.rows).toHaveLength(1);
      const aborted = new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve(), { once: true })
      );
      await second.query("SELECT pg_terminate_backend($1)", [backends.rows[0]?.pid]);
      await aborted;
      return "must not be accepted";
    })).rejects.toThrow();
    expect(await withPostgreSqlOwnership(second, scope, () => Promise.resolve("replacement")))
      .toEqual({ status: "executed", value: "replacement" });
  });

  it("never returns its session to the pool", async () =>
  {
    await withPostgreSqlOwnership(first, scope, () => Promise.resolve());
    expect(first.totalCount).toBe(0);
  });
});
