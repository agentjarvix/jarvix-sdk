import { describe, expect, it } from "vitest";
import {
  ApplicationCapabilitySchema,
  PutApplicationCapabilitySchema,
  ReceivedApplicationCapabilitySchema,
  RunsSchema,
} from "../src/domain/entities/contract/index.ts";

const extension = { kind: "APPLICATION", wakes: [{ on: "MESSAGE", scope: "ANY" }] };
const manifest = {
  name: "household",
  version: "1.0.0",
  description: "How this assistant treats the family.",
  extensions: { "com.agentjarvix": extension },
};
const instructions = {
  conversation: { text: "Answer in few words.", runs: ["CONVERSATION"] },
  notes: { text: "Note what is missing at home.", runs: ["CAPTURE"] },
  always: { text: "Call people by their first name." },
};

/** Without runs, an instruction is for every one but the silent capture. */
const stored = {
  ...instructions,
  always: { ...instructions.always, runs: ["CONVERSATION", "WORK", "COMPOSITION"] },
};

function withExtension(change: object): object
{
  return {
    manifest: { ...manifest, extensions: { "com.agentjarvix": { ...extension, ...change } } },
    instructions,
  };
}

describe("an application's own capability", () =>
{
  it("is a manifest and its instructions, each for the runs it names", () =>
  {
    expect(PutApplicationCapabilitySchema.parse({ manifest, instructions })).toEqual({
      manifest,
      instructions: stored,
    });
  });

  it("never sends to the silent capture an instruction that does not name it", () =>
  {
    const parsed = PutApplicationCapabilitySchema.parse({ manifest, instructions });
    const captured = Object.entries(parsed.instructions)
      .filter(([, { runs }]) => runs.includes("CAPTURE")).map(([name]) => name);
    expect(captured).toEqual(["notes"]);
  });

  it.each([
    ["an entry module", withExtension({ entry: "./src/index.ts" })],
    ["settings", withExtension({ settings: { type: "object" } })],
    ["model aliases", withExtension({ modelAliases: ["decision"] })],
    ["access", withExtension({ access: [{ kind: "READ_MEMORY" }] })],
    ["costs", withExtension({ costs: [{ unit: "SEARCH", usd: "0.01", description: "A search" }] })],
    ["another capability", withExtension({ requires: ["web-search"] })],
    ["the kind of an installed one", withExtension({ kind: "CORE" })],
    ["a timer", withExtension({ wakes: [{ on: "TIMER" }] })],
    ["no conversation at all", withExtension({ wakes: [] })],
    ["tools of its own", { manifest: { ...manifest, mcpServers: {} }, instructions }],
    ["no instruction", { manifest, instructions: {} }],
    ["an empty instruction", { manifest, instructions: { always: { text: " " } } }],
    ["an unknown run", { manifest, instructions: { always: { text: "Be kind.", runs: ["LEARNING"] } } }],
    ["a name with a path", { manifest: { ...manifest, name: "../household" }, instructions }],
  ])("refuses %s", (_what, sent) =>
  {
    expect(PutApplicationCapabilitySchema.safeParse(sent).success).toBe(false);
  });

  it("takes 64 KB of text in all, counted in bytes", () =>
  {
    const half = 32 * 1024;
    const sent = (second: string) => ({
      manifest,
      instructions: { first: { text: "a".repeat(half) }, second: { text: second } },
    });
    expect(PutApplicationCapabilitySchema.safeParse(sent("a".repeat(half))).success).toBe(true);
    expect(PutApplicationCapabilitySchema.safeParse(sent("a".repeat(half + 1))).success).toBe(false);
    // As many letters, one byte more.
    expect(PutApplicationCapabilitySchema.safeParse(sent("a".repeat(half - 1) + "é")).success).toBe(false);
  });

  it("is read by an application whose SDK is older than the Runtime", () =>
  {
    const answer = { manifest, instructions: stored, createdAt: "2026-12-24T00:00:00Z" };
    expect(ApplicationCapabilitySchema.parse(answer)).toEqual(answer);
    const newer = {
      ...withExtension({ wakes: [{ on: "MESSAGE", scope: "CHANNEL" }], added: true }),
      createdAt: answer.createdAt,
      added: true,
    };
    expect(ReceivedApplicationCapabilitySchema.parse(newer).instructions).toEqual(instructions);
  });
});

it("reaches the silent capture only when the runs name it", () =>
{
  expect(RunsSchema.parse(undefined)).toEqual(["CONVERSATION", "WORK", "COMPOSITION"]);
  expect(RunsSchema.parse(["CAPTURE"])).toEqual(["CAPTURE"]);
  for (const refused of [[], ["LEARNING"], null])
  {
    expect(RunsSchema.safeParse(refused).success, JSON.stringify(refused)).toBe(false);
  }
});
