import { describe, expect, it } from "vitest";
import {
  CallerHeaderInvalid,
  CallerRefused,
  readPlatformCaller,
  readServiceCaller,
  type ServiceCaller,
  type VerifiedCaller,
} from "../src/infrastructure/access/index.ts";

const runtime: VerifiedCaller = { platformId: "jarvix-runtime", trusted: true };
const hospital: VerifiedCaller = { platformId: "app-hospital", trusted: false };
const names = {
  "x-jarvix-platform": "app-hospital",
  "x-jarvix-tenant": "São Paulo, unit 1",
  "x-jarvix-agent": "reception",
  "x-jarvix-person": "ana@example.test",
  "x-jarvix-group": "120363000000000001@g.us",
  "x-jarvix-run": "WORK",
};

const agentOnly = {
  "x-jarvix-platform": "app-hospital",
  "x-jarvix-tenant": "home",
  "x-jarvix-agent": "reception",
};
/** The headers that a version before 0.4.0 sends. */
const earlier = { "x-jarvix-application": "app-hospital", "x-jarvix-tenant": "home" };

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
  it("is read from the headers, in the platform's own ids", () =>
  {
    expect(read(names)).toEqual({
      platformId: "app-hospital",
      tenantId: "São Paulo, unit 1",
      agentId: "reception",
      personId: "ana@example.test",
      groupId: "120363000000000001@g.us",
      run: "WORK",
    });
  });

  it("has no person, group or kind of run when they were not sent", () =>
  {
    expect(read(agentOnly)).toEqual({ platformId: "app-hospital", tenantId: "home", agentId: "reception" });
  });

  it("gives the Runtime's own ids of a trusted caller only, and a private conversation with no groups as an empty list", () =>
  {
    const person = "0199a000-0000-7000-8000-000000000001";
    const group = "0199a000-0000-7000-8000-000000000002";
    const other = "0199a000-0000-7000-8000-000000000003";
    const inPrivate = new Headers({
      ...agentOnly,
      "x-jarvix-runtime-person": person,
      "x-jarvix-runtime-person-groups": `${group},${other}`,
    });
    const read = { runtimePersonId: person, runtimePersonGroupIds: [group, other] };
    expect(readServiceCaller(inPrivate, runtime)).toMatchObject(read);
    expect(readPlatformCaller(inPrivate, runtime)).toMatchObject(read);
    const named = { platformId: "app-hospital", tenantId: "home", agentId: "reception" };
    expect(readServiceCaller(inPrivate, hospital)).toEqual(named);
    const alone = new Headers({
      ...agentOnly,
      "x-jarvix-runtime-person": person,
      "x-jarvix-runtime-person-groups": "",
    });
    expect(readServiceCaller(alone, runtime).runtimePersonGroupIds).toEqual([]);
    const inGroup = new Headers({
      ...agentOnly,
      "x-jarvix-runtime-person": person,
      "x-jarvix-runtime-group": group,
    });
    expect(readServiceCaller(inGroup, runtime)).toEqual({
      ...named,
      runtimePersonId: person,
      runtimeGroupId: group,
    });
  });

  it.each(["x-jarvix-runtime-person", "x-jarvix-runtime-person-groups", "x-jarvix-runtime-group"])(
    "refuses %s when it is not an id of the Runtime",
    (name) =>
    {
      expect(() => readServiceCaller(new Headers({ ...agentOnly, [name]: "ana" }), runtime))
        .toThrow(new CallerHeaderInvalid(name));
    },
  );

  it("reads a kind of run that a newer Runtime added as UNKNOWN", () =>
  {
    expect(read({ ...names, "x-jarvix-run": "ADDED_LATER" }).run).toBe("UNKNOWN");
  });

  it("is refused when a caller that is not trusted names another platform", () =>
  {
    expect(read(names, hospital).platformId).toBe("app-hospital");
    expect(() => read({ ...names, "x-jarvix-platform": "app-school" }, hospital)).toThrow(CallerRefused);
    expect(() => read({ ...earlier, "x-jarvix-application": "app-school" }, hospital)).toThrow(CallerRefused);
  });

  it.each(["x-jarvix-platform", "x-jarvix-tenant", "x-jarvix-agent"] as const)(
    "needs %s, and never reads the call as one of an earlier version",
    (name) =>
    {
      expect(() => read(without(name))).toThrow(new CallerHeaderInvalid(name));
      expect(() => read({ ...without(name), "x-jarvix-application": "app-hospital" }))
        .toThrow(new CallerHeaderInvalid(name));
    },
  );

  it("reads the headers before 0.4.0 as the platform and the agent, and does not guess the tenant", () =>
  {
    expect(read(earlier)).toEqual({ platformId: "app-hospital", agentId: "home" });
    const { "x-jarvix-application": _named, ...unnamed } = earlier;
    expect(read(unnamed, hospital)).toEqual({ platformId: "app-hospital", agentId: "home" });
    expect(() => read(unnamed)).toThrow(new CallerHeaderInvalid("x-jarvix-application"));
    expect(() => read({ "x-jarvix-application": "app-hospital" }))
      .toThrow(new CallerHeaderInvalid("x-jarvix-tenant"));
  });

  it("takes the earlier header beside the new ones only when it names the same platform", () =>
  {
    expect(read({ ...names, "x-jarvix-application": "app-hospital" })).toEqual(read(names));
    expect(() => read({ ...names, "x-jarvix-application": "app-school" }))
      .toThrow(new CallerHeaderInvalid("x-jarvix-application"));
  });

  it.each(["x-jarvix-platform", "x-jarvix-tenant", "x-jarvix-agent", "x-jarvix-person", "x-jarvix-group"])(
    "limits %s to 200 characters once decoded, and refuses an empty or broken one",
    (name) =>
    {
      expect(() => read({ ...names, [name]: "ã".repeat(200) })).not.toThrow();
      const invalid = new CallerHeaderInvalid(name);
      expect(() => read({ ...names, [name]: "ã".repeat(201) })).toThrow(invalid);
      expect(() => read({ ...names, [name]: "" })).toThrow(invalid);
      expect(() =>
        readServiceCaller(
          new Headers({ ...agentOnly, [name]: "%E0%A4%A" }),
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

  it("reads the id of what the person has open on the page, and refuses what cannot be one", () =>
  {
    const sent = (id: string) => read({ ...names, "x-jarvix-context-id": id });
    expect(sent("página 1").contextId).toBe("página 1");
    expect(read(names)).not.toHaveProperty("contextId");
    for (const invalid of ["", "a".repeat(65)])
    {
      expect(() => sent(invalid)).toThrow(new CallerHeaderInvalid("x-jarvix-context-id"));
    }
  });

  it("reads the access to all that the agent has only from the exact word, and anything else is no access", () =>
  {
    expect(read({ ...names, "x-jarvix-agent-access": "true" }).agentAccess).toBe(true);
    expect(read(names)).not.toHaveProperty("agentAccess");
    for (const other of ["", "false", "TRUE", "1", "yes", "true,true", "%"])
    {
      const caller = readServiceCaller(
        new Headers({ ...agentOnly, "x-jarvix-agent-access": other }),
        { platformId: "jarvix-runtime", trusted: true },
      );
      expect(caller).not.toHaveProperty("agentAccess");
    }
  });

  it("reads the earlier name of that access only in a call with the earlier headers", () =>
  {
    expect(read({ ...earlier, "x-jarvix-tenant-access": "true" }).agentAccess).toBe(true);
    expect(read({ ...names, "x-jarvix-tenant-access": "true" })).not.toHaveProperty("agentAccess");
    expect(read({ ...earlier, "x-jarvix-agent-access": "true" })).not.toHaveProperty("agentAccess");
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
        new Headers({ ...agentOnly, [name]: value }),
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

describe("For whom the platform's own code calls a service", () =>
{
  const customer = { "x-jarvix-platform": "app-hospital", "x-jarvix-tenant": "home" };

  it("is a whole customer when no agent was sent, which a call of an agent never is", () =>
  {
    const headers = new Headers(customer);
    expect(readPlatformCaller(headers, runtime)).toEqual({ platformId: "app-hospital", tenantId: "home" });
    expect(() => readServiceCaller(headers, runtime)).toThrow(new CallerHeaderInvalid("x-jarvix-agent"));
  });

  it("reads the rest as in any other call", () =>
  {
    const encoded = new Headers(
      Object.entries(names).map(([name, value]): [string, string] => [name, encodeURIComponent(value)]),
    );
    expect(readPlatformCaller(encoded, runtime)).toEqual(read(names));
    expect(readPlatformCaller(new Headers(earlier), runtime)).toEqual(read(earlier));
  });

  it("still needs the customer, a valid agent when there is one, and the right to name the platform", () =>
  {
    const refused = (sent: Readonly<Record<string, string>>, caller = runtime) => () =>
      readPlatformCaller(new Headers(sent), caller);
    expect(refused({ "x-jarvix-platform": "app-hospital" })).toThrow(
      new CallerHeaderInvalid("x-jarvix-tenant"),
    );
    expect(refused({ ...customer, "x-jarvix-agent": "" })).toThrow(new CallerHeaderInvalid("x-jarvix-agent"));
    expect(refused({ ...agentOnly, "x-jarvix-platform": "app-school" }, hospital)).toThrow(CallerRefused);
  });
});
