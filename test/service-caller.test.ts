import { describe, expect, it } from "vitest";
import {
  CallerHeaderInvalid,
  CallerRefused,
  readServiceCaller,
  type ServiceCaller,
  type VerifiedCaller,
} from "../src/infrastructure/access/index.ts";

const envoy: VerifiedCaller = { applicationId: "envoy", trusted: true };
const hospital: VerifiedCaller = { applicationId: "app-hospital", trusted: false };
const names = {
  "x-envoy-application": "app-hospital",
  "x-envoy-tenant": "São Paulo, unit 1",
  "x-envoy-person": "ana@example.test",
  "x-envoy-group": "120363000000000001@g.us",
  "x-envoy-run": "WORK",
};

/** The caller read from these headers, encoded as Envoy sends them. */
function read(sent: Readonly<Record<string, string>>, caller = envoy): ServiceCaller
{
  const encoded = Object.entries(sent).map((
    [name, value],
  ): [string, string] => [name, encodeURIComponent(value)]);
  return readServiceCaller(new Headers(encoded), caller);
}

function without(name: keyof typeof names): Record<string, string>
{
  return Object.fromEntries(Object.entries(names).filter(([other]) => other !== name));
}

describe("For whom a call to a service is made", () =>
{
  it("is read from the headers, in the application's own ids", () =>
  {
    expect(read(names)).toEqual({
      applicationId: "app-hospital",
      tenantId: "São Paulo, unit 1",
      personId: "ana@example.test",
      groupId: "120363000000000001@g.us",
      run: "WORK",
    });
  });

  it("has no person, group or kind of run when they were not sent", () =>
  {
    expect(read({ "x-envoy-application": "app-hospital", "x-envoy-tenant": "home" })).toEqual({
      applicationId: "app-hospital",
      tenantId: "home",
    });
  });

  it("reads a kind of run that a newer Envoy added as UNKNOWN", () =>
  {
    expect(read({ ...names, "x-envoy-run": "ADDED_LATER" }).run).toBe("UNKNOWN");
  });

  it("is the application of the access when the caller is not trusted, named or not", () =>
  {
    expect(read(names, hospital).applicationId).toBe("app-hospital");
    expect(read(without("x-envoy-application"), hospital).applicationId).toBe("app-hospital");
  });

  it("is refused when a caller that is not trusted names another application", () =>
  {
    expect(() => read({ ...names, "x-envoy-application": "app-school" }, hospital)).toThrow(CallerRefused);
  });

  it.each(["x-envoy-application", "x-envoy-tenant"] as const)("needs %s", (name) =>
  {
    expect(() => read(without(name))).toThrow(new CallerHeaderInvalid(name));
  });

  it.each(["x-envoy-application", "x-envoy-tenant", "x-envoy-person", "x-envoy-group"])(
    "limits %s to 200 characters once decoded, and refuses an empty or broken one",
    (name) =>
    {
      expect(() => read({ ...names, [name]: "ã".repeat(200) })).not.toThrow();
      const invalid = new CallerHeaderInvalid(name);
      expect(() => read({ ...names, [name]: "ã".repeat(201) })).toThrow(invalid);
      expect(() => read({ ...names, [name]: "" })).toThrow(invalid);
      expect(() =>
        readServiceCaller(
          new Headers({ ...without("x-envoy-tenant"), "x-envoy-tenant": "home", [name]: "%E0%A4%A" }),
          envoy,
        )
      )
        .toThrow(invalid);
    },
  );

  it("reads the piece of work of the call, and refuses what is not its id", () =>
  {
    const workId = "0199a000-0000-7000-8000-000000000050";
    expect(read({ ...names, "x-envoy-work": workId }).workId).toBe(workId);
    for (const invalid of ["finding-881", ""])
    {
      expect(() => read({ ...names, "x-envoy-work": invalid })).toThrow(
        new CallerHeaderInvalid("x-envoy-work"),
      );
    }
  });

  it("reads the access to the whole tenant only from the exact word, and anything else is no access", () =>
  {
    expect(read({ ...names, "x-envoy-tenant-access": "true" }).tenantAccess).toBe(true);
    expect(read(names)).not.toHaveProperty("tenantAccess");
    for (const other of ["", "false", "TRUE", "1", "yes", "true,true", "%"])
    {
      const caller = readServiceCaller(
        new Headers({ ...names, "x-envoy-tenant-access": other }),
        { applicationId: "envoy", trusted: true },
      );
      expect(caller).not.toHaveProperty("tenantAccess");
    }
  });

  it("reads the person's time zone, and refuses one that does not exist", () =>
  {
    expect(read({ ...names, "x-envoy-time-zone": "America/Sao_Paulo" }).timeZone).toBe("America/Sao_Paulo");
    for (const timeZone of ["America/Nowhere", "-03:00", ""])
    {
      expect(() => read({ ...names, "x-envoy-time-zone": timeZone }))
        .toThrow(new CallerHeaderInvalid("x-envoy-time-zone"));
    }
  });

  it.each(
    [["x-envoy-person-groups", "personGroupIds"], ["x-envoy-group-members", "groupMemberIds"]] as const,
  )("reads up to 256 ids from %s, and refuses more, an empty or a broken one", (name, field) =>
  {
    const readList = (value: string) =>
      readServiceCaller(
        new Headers({ "x-envoy-application": "app-hospital", "x-envoy-tenant": "home", [name]: value }),
        envoy,
      )[field];
    const ids = ["ana, of the 2nd floor", "joão"];
    expect(readList(ids.map(encodeURIComponent).join(","))).toEqual(ids);
    expect(readList(ids.map(encodeURIComponent).join(", "))).toEqual(ids);
    expect(readList("")).toEqual([]);
    const many = Array.from({ length: 257 }, (_, index) => `id-${String(index)}`);
    expect(readList(many.slice(1).join(","))).toEqual(many.slice(1));
    for (const invalid of [many.join(","), "ana,,bruno", "ana,", "ana,%E0%A4%A", "a".repeat(201)])
    {
      expect(() => readList(invalid)).toThrow(new CallerHeaderInvalid(name));
    }
  });
});
