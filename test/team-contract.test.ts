import { describe, expect, it } from "vitest";
import {
  AddTeamMemberSchema,
  AgentTeamSchema,
  ChangeTeamMemberSchema,
  ChangeTeamSettingsSchema,
  OrderTeamSchema,
  TeamMemberSchema,
  TeamPhoneSchema,
  TeamSettingsSchema,
} from "../src/domain/entities/contract/index.ts";

const memberId = "01900000-0000-7000-8000-0000000000a1";
const agent = { externalTenantId: "clinic", externalAgentId: "reception" };
const add = {
  externalTenantId: "clinic",
  name: "Ana",
  phone: "+5520080000001",
  mayAnswer: true,
  mayApprove: false,
  mayTake: true,
};

describe("the team that an agent asks for help", () =>
{
  it("takes a phone only in international format", () =>
  {
    for (const phone of ["+5520080000001", "+552000000001", "+14155550100"])
    {
      expect(TeamPhoneSchema.safeParse(phone).success, phone).toBe(true);
    }
    for (const phone of ["5520080000001", "+0520980000001", "+55 20 08000-0001", "+1234567"])
    {
      expect(TeamPhoneSchema.safeParse(phone).success, phone).toBe(false);
    }
  });

  it("adds someone without a subject, and refuses a call that misses a permission or names an unknown field", () =>
  {
    expect(AddTeamMemberSchema.parse(add)).toEqual(add);
    expect(AddTeamMemberSchema.parse({ ...add, subject: null })).toMatchObject({ subject: null });
    const { mayTake: _mayTake, ...withoutTake } = add;
    expect(AddTeamMemberSchema.safeParse(withoutTake).success).toBe(false);
    expect(AddTeamMemberSchema.safeParse({ ...add, position: 1 }).success).toBe(false);
  });

  it("changes any field alone, and keeps a subject that is not blank", () =>
  {
    expect(ChangeTeamMemberSchema.parse({ externalTenantId: "clinic", memberId, subject: "preços" }))
      .toMatchObject({ subject: "preços" });
    expect(ChangeTeamMemberSchema.safeParse({ externalTenantId: "clinic", memberId, subject: " " }).success)
      .toBe(false);
    expect(ChangeTeamMemberSchema.safeParse({ externalTenantId: "clinic", memberId: "1" }).success).toBe(
      false,
    );
  });

  it("orders the list by member ids", () =>
  {
    expect(OrderTeamSchema.safeParse({ externalTenantId: "clinic", memberIds: [memberId] }).success).toBe(
      true,
    );
    expect(OrderTeamSchema.safeParse({ externalTenantId: "clinic", memberIds: ["1"] }).success).toBe(false);
  });

  it("shows a member and the settings as the Runtime answers them", () =>
  {
    const member = {
      memberId,
      name: "Ana",
      phone: "+5520080000001",
      subject: null,
      mayAnswer: true,
      mayApprove: true,
      mayTake: false,
      isOwner: false,
      wrongNumberAt: null,
      position: 1,
    };
    expect(TeamMemberSchema.parse(member)).toEqual(member);
    const invited = { memberId, state: "INVITED", stateSince: "2026-12-30T18:00:00Z", firstWroteAt: null };
    expect(AgentTeamSchema.parse({ members: [invited] })).toEqual({ members: [invited] });
    const settings = {
      routing: "SUBJECT_THEN_ORDER",
      waitMinutes: 30,
      whenNoAnswer: "NEXT",
      emailOwners: true,
      ownerFallback: null,
    };
    expect(TeamSettingsSchema.parse(settings)).toEqual(settings);
    expect(
      TeamSettingsSchema.parse({
        ...settings,
        ownerFallback: { externalPersonId: null, phone: "+5520080000002" },
      }),
    ).toMatchObject({ ownerFallback: { phone: "+5520080000002" } });
  });

  it("keeps the wait between 5 minutes and a day", () =>
  {
    expect(ChangeTeamSettingsSchema.safeParse({ ...agent, waitMinutes: 4 }).success).toBe(
      false,
    );
    expect(ChangeTeamSettingsSchema.safeParse({ ...agent, waitMinutes: 1441 }).success)
      .toBe(false);
    expect(ChangeTeamSettingsSchema.parse({ ...agent, whenNoAnswer: "SAME" })).toEqual({
      ...agent,
      whenNoAnswer: "SAME",
    });
  });
});
