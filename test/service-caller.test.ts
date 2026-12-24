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
});
