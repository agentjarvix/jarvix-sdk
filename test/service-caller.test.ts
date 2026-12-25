import { describe, expect, it } from "vitest";
import {
  CallerHeaderInvalid,
  CallerRefused,
  readServiceCaller,
  type ServiceCaller,
  type VerifiedCaller,
} from "../src/infrastructure/access/index.ts";

const runtime: VerifiedCaller = { applicationId: "jarvix-runtime", trusted: true };
const hospital: VerifiedCaller = { applicationId: "app-hospital", trusted: false };
const names = {
  "x-jarvix-application": "app-hospital",
  "x-jarvix-tenant": "São Paulo, unit 1",
  "x-jarvix-person": "ana@example.test",
  "x-jarvix-group": "120363000000000001@g.us",
  "x-jarvix-run": "WORK",
};

/** The caller read from these headers, encoded as the Runtime sends them. */
function read(sent: Readonly<Record<string, string>>, caller = runtime): ServiceCaller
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
    expect(read({ "x-jarvix-application": "app-hospital", "x-jarvix-tenant": "home" })).toEqual({
      applicationId: "app-hospital",
      tenantId: "home",
    });
  });

  it("reads a kind of run that a newer Runtime added as UNKNOWN", () =>
  {
    expect(read({ ...names, "x-jarvix-run": "ADDED_LATER" }).run).toBe("UNKNOWN");
  });

  it("is the application of the access when the caller is not trusted, named or not", () =>
  {
    expect(read(names, hospital).applicationId).toBe("app-hospital");
    expect(read(without("x-jarvix-application"), hospital).applicationId).toBe("app-hospital");
  });

  it("is refused when a caller that is not trusted names another application", () =>
  {
    expect(() => read({ ...names, "x-jarvix-application": "app-school" }, hospital)).toThrow(CallerRefused);
  });

  it.each(["x-jarvix-application", "x-jarvix-tenant"] as const)("needs %s", (name) =>
  {
    expect(() => read(without(name))).toThrow(new CallerHeaderInvalid(name));
  });

  it.each(["x-jarvix-application", "x-jarvix-tenant", "x-jarvix-person", "x-jarvix-group"])(
    "limits %s to 200 characters once decoded, and refuses an empty or broken one",
    (name) =>
    {
      expect(() => read({ ...names, [name]: "ã".repeat(200) })).not.toThrow();
      const invalid = new CallerHeaderInvalid(name);
      expect(() => read({ ...names, [name]: "ã".repeat(201) })).toThrow(invalid);
      expect(() => read({ ...names, [name]: "" })).toThrow(invalid);
      expect(() =>
        readServiceCaller(
          new Headers({ ...without("x-jarvix-tenant"), "x-jarvix-tenant": "home", [name]: "%E0%A4%A" }),
          runtime,
        )
      )
        .toThrow(invalid);
    },
  );

  it("reads the piece of work of the call, and refuses what is not its id", () =>
  {
    const workId = "0199a000-0000-7000-8000-000000000050";
    expect(read({ ...names, "x-jarvix-work": workId }).workId).toBe(workId);
    for (const invalid of ["finding-881", ""])
    {
      expect(() => read({ ...names, "x-jarvix-work": invalid })).toThrow(
        new CallerHeaderInvalid("x-jarvix-work"),
      );
    }
  });

  it("reads the message that the run answers, and refuses what is not its id", () =>
  {
    const messageId = "0199a000-0000-7000-8000-000000000060";
    expect(read({ ...names, "x-jarvix-message": messageId }).messageId).toBe(messageId);
    expect(read(names)).not.toHaveProperty("messageId");
    expect(() => read({ ...names, "x-jarvix-message": "finding-881" })).toThrow(
      new CallerHeaderInvalid("x-jarvix-message"),
    );
  });

  it("reads the access to the whole tenant only from the exact word, and anything else is no access", () =>
  {
    expect(read({ ...names, "x-jarvix-tenant-access": "true" }).tenantAccess).toBe(true);
    expect(read(names)).not.toHaveProperty("tenantAccess");
    for (const other of ["", "false", "TRUE", "1", "yes", "true,true", "%"])
    {
      const caller = readServiceCaller(
        new Headers({ ...names, "x-jarvix-tenant-access": other }),
        { applicationId: "jarvix-runtime", trusted: true },
      );
      expect(caller).not.toHaveProperty("tenantAccess");
    }
  });

  it("reads the person's time zone, and refuses one that does not exist", () =>
  {
    expect(read({ ...names, "x-jarvix-time-zone": "America/Sao_Paulo" }).timeZone).toBe("America/Sao_Paulo");
    for (const timeZone of ["America/Nowhere", "-03:00", ""])
    {
      expect(() => read({ ...names, "x-jarvix-time-zone": timeZone }))
        .toThrow(new CallerHeaderInvalid("x-jarvix-time-zone"));
    }
  });

  it.each(
    [["x-jarvix-person-groups", "personGroupIds"], ["x-jarvix-group-members", "groupMemberIds"]] as const,
  )("reads up to 256 ids from %s, and refuses more, an empty or a broken one", (name, field) =>
  {
    const readList = (value: string) =>
      readServiceCaller(
        new Headers({ "x-jarvix-application": "app-hospital", "x-jarvix-tenant": "home", [name]: value }),
        runtime,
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
