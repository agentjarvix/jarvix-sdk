import { describe, expect, test } from "vitest";
import { CapabilityManifestSchema, runtimeExtensionKey } from "../src/application/capability/index.ts";
import { ApplicationCapabilityManifestSchema } from "../src/domain/entities/contract/application-capability.ts";

const followUp = {
  name: "follow-up",
  version: "0.1.0",
  description: "Insists when the person does not answer.",
  extensions: {
    [runtimeExtensionKey]: {
      kind: "CORE",
      entry: "./src/index.ts",
      settings: {
        type: "object",
        properties: {
          intervalMinutes: { type: "integer", minimum: 1, default: 60 },
          maximumAttempts: { type: "integer", minimum: 0, default: 2 },
        },
      },
      wakes: [{ on: "TIMER" }],
      modelAliases: ["conversation"],
    },
  },
};

const challenge = {
  name: "challenge-of-the-month",
  version: "1.2.0",
  description: "Posts a monthly challenge in the tenant's groups.",
  license: "Apache-2.0",
  extensions: {
    [runtimeExtensionKey]: {
      kind: "COMMUNITY",
      entry: "./dist/index.js",
      settings: { type: "object", properties: { theme: { type: "string" } } },
      wakes: [{ on: "TIMER" }, { on: "MESSAGE", scope: "GROUP" }],
      requires: ["groups"],
      access: [{ kind: "NETWORK", hosts: ["challenge.example.org"] }],
    },
  },
};

describe("capability manifest", () =>
{
  test("reads a core and a community capability, with defaults for what they leave out", () =>
  {
    const core = CapabilityManifestSchema.parse(followUp).extensions[runtimeExtensionKey];
    expect(core.requires).toEqual([]);
    expect(core.access).toEqual([]);
    const community = CapabilityManifestSchema.parse(challenge).extensions[runtimeExtensionKey];
    expect(community.requires).toEqual(["groups"]);
  });

  test("opens works of its own only when it says so", () =>
  {
    const withOpensWork = (opensWork: unknown) => ({
      ...followUp,
      extensions: { [runtimeExtensionKey]: { ...followUp.extensions[runtimeExtensionKey], opensWork } },
    });
    expect(CapabilityManifestSchema.parse(followUp).extensions[runtimeExtensionKey].opensWork).toBe(false);
    expect(CapabilityManifestSchema.parse(withOpensWork(true)).extensions[runtimeExtensionKey].opensWork)
      .toBe(
        true,
      );
    expect(CapabilityManifestSchema.safeParse(withOpensWork("yes")).success).toBe(false);
  });

  test("closes within limits only when an installed capability says so", () =>
  {
    const closes = (stated: object) =>
      CapabilityManifestSchema.safeParse({
        ...followUp,
        extensions: { [runtimeExtensionKey]: { ...followUp.extensions[runtimeExtensionKey], ...stated } },
      }).data?.extensions[runtimeExtensionKey].closesWithinLimits;
    expect(closes({})).toBe(false);
    expect(closes({ closesWithinLimits: true })).toBe(true);
    expect(closes({ closesWithinLimits: "yes" })).toBeUndefined();
    const ofApplication = (stated: object) =>
      ApplicationCapabilityManifestSchema.safeParse({
        name: "negotiation",
        version: "1.0.0",
        description: "How the assistant negotiates.",
        extensions: {
          [runtimeExtensionKey]: {
            kind: "APPLICATION",
            wakes: [{ on: "MESSAGE", scope: "ANY" }],
            ...stated,
          },
        },
      }).success;
    expect(ofApplication({})).toBe(true);
    expect(ofApplication({ closesWithinLimits: true })).toBe(false);
  });

  test("joins the works that another capability opened unless it says not to", () =>
  {
    const joins = (stated: object) =>
      CapabilityManifestSchema.safeParse({
        ...followUp,
        extensions: { [runtimeExtensionKey]: { ...followUp.extensions[runtimeExtensionKey], ...stated } },
      }).data?.extensions[runtimeExtensionKey].joinsOpenedWork;
    expect(joins({})).toBe(true);
    expect(joins({ joinsOpenedWork: false })).toBe(false);
    expect(joins({ joinsOpenedWork: "no" })).toBeUndefined();
  });

  test("stays on while the work of the tenant is off unless it says that it needs work", () =>
  {
    const needs = (stated: object) =>
      CapabilityManifestSchema.safeParse({
        ...followUp,
        extensions: { [runtimeExtensionKey]: { ...followUp.extensions[runtimeExtensionKey], ...stated } },
      }).data?.extensions[runtimeExtensionKey].needsWork;
    expect(needs({})).toBe(false);
    expect(needs({ needsWork: true })).toBe(true);
    expect(needs({ needsWork: "yes" })).toBeUndefined();
  });

  test("keeps fields of Agent Plugins and of other vendors that the Runtime does not read", () =>
  {
    const parsed = CapabilityManifestSchema.parse({
      ...followUp,
      keywords: ["follow-up"],
      extensions: { ...followUp.extensions, "com.example.other": { anything: true } },
    });
    expect(parsed["keywords"]).toEqual(["follow-up"]);
  });

  test("refuses a manifest without the Runtime's part, an unknown wake and a misspelled field", () =>
  {
    expect(CapabilityManifestSchema.safeParse({ ...followUp, extensions: {} }).success).toBe(false);
    const withWake = (wake: unknown) => ({
      ...followUp,
      extensions: { [runtimeExtensionKey]: { ...followUp.extensions[runtimeExtensionKey], wakes: [wake] } },
    });
    expect(CapabilityManifestSchema.safeParse(withWake({ on: "CRON" })).success).toBe(false);
    expect(
      CapabilityManifestSchema.safeParse({
        ...followUp,
        extensions: {
          [runtimeExtensionKey]: { ...followUp.extensions[runtimeExtensionKey], require: ["groups"] },
        },
      }).success,
    ).toBe(false);
  });
});
