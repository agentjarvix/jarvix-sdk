import { describe, expect, it } from "vitest";
import { PutApplicationActionsSchema } from "../src/domain/entities/contract/index.ts";

const save = { name: "save_reminder", description: "Saves a reminder." };

describe("the actions that an application declares", () =>
{
  it("need an OK and stay out of the silent notes of a group unless they say otherwise", () =>
  {
    const list = { name: "list_reminders", description: "Lists them.", approval: "FREE", runs: ["CAPTURE"] };
    expect(PutApplicationActionsSchema.parse({ actions: [save, list] })).toEqual({
      actions: [
        { ...save, approval: "REQUIRED", runs: ["CONVERSATION", "WORK", "COMPOSITION"] },
        list,
      ],
    });
  });

  it("may be none", () =>
  {
    expect(PutApplicationActionsSchema.parse({ actions: [] })).toEqual({ actions: [] });
  });

  it.each([
    ["the same action twice", { actions: [save, { ...save, approval: "FREE" }] }],
    ["an unknown kind of run", { actions: [{ ...save, runs: ["ANSWER"] }] }],
    ["an unknown approval", { actions: [{ ...save, approval: "MAYBE" }] }],
    ["an unknown field of an action", { actions: [{ ...save, free: true }] }],
    ["an unknown field", { actions: [], capabilities: [] }],
    ["no list", {}],
  ])("are refused with %s", (_name, sent) =>
  {
    expect(PutApplicationActionsSchema.safeParse(sent).success).toBe(false);
  });
});
