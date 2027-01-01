import { describe, expect, it } from "vitest";
import {
  AddTeamMemberSchema,
  AgentTeamSchema,
  AnswerTeamQuestionSchema,
  ChangeTeamMemberSchema,
  ChangeTeamSettingsSchema,
  ListTeamQuestionsSchema,
  OrderTeamSchema,
  TeamMemberSchema,
  TeamPhoneSchema,
  TeamQuestionSchema,
  TeamSettingsSchema,
} from "../src/domain/entities/contract/index.ts";

const memberId = "01900000-0000-7000-8000-0000000000a1";
const agent = { externalTenantId: "clinic", externalAgentId: "reception" };
const phone = { channel: "WHATSAPP", address: "+5520080000001" };
const add = {
  externalTenantId: "clinic",
  name: "Ana",
  addresses: [phone],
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

  it("reaches someone at 1 to 10 addresses, and no longer takes a phone alone", () =>
  {
    const other = { channel: "WHATSAPP", address: "+5520080000002" };
    expect(AddTeamMemberSchema.parse({ ...add, addresses: [phone, other] })).toMatchObject({
      addresses: [phone, other],
    });
    expect(AddTeamMemberSchema.safeParse({ ...add, addresses: [] }).success).toBe(false);
    expect(
      AddTeamMemberSchema.safeParse({ ...add, addresses: Array.from({ length: 11 }, () => phone) }).success,
    )
      .toBe(false);
    const { addresses: _addresses, ...withoutAddresses } = add;
    expect(AddTeamMemberSchema.safeParse({ ...withoutAddresses, phone: phone.address }).success).toBe(false);
    expect(ChangeTeamMemberSchema.parse({ externalTenantId: "clinic", memberId, addresses: [other] }))
      .toMatchObject({ addresses: [other] });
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
      addresses: [
        { ...phone, wrongNumberAt: null },
        { channel: "WHATSAPP", address: "+5520080000002", wrongNumberAt: "2026-12-30T18:00:00Z" },
      ],
      subject: null,
      mayAnswer: true,
      mayApprove: true,
      mayTake: false,
      isOwner: false,
      position: 1,
    };
    expect(TeamMemberSchema.parse(member)).toEqual(member);
    expect(TeamMemberSchema.safeParse({ ...member, addresses: [phone] }).success).toBe(false);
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
        ownerFallback: { externalPersonId: null, addresses: [phone] },
      }),
    ).toMatchObject({ ownerFallback: { addresses: [phone] } });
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

describe("the questions for the team", () =>
{
  const reference = { externalTenantId: "clinic", externalAgentId: "ana" };
  const question = {
    questionId: "01900000-0000-7000-8000-0000000000b1",
    text: "Do you deliver on Sundays?",
    reason: "ASKING",
    askedMemberIds: [memberId, null],
    askedSince: "2026-12-31T12:00:00.000Z",
    askedVia: "LIST",
    customerTold: true,
    createdAt: "2026-12-31T11:00:00.000Z",
    closedAt: null,
  };

  it("never says who asked, and names the conversation only when it is given", () =>
  {
    expect(TeamQuestionSchema.parse(question)).toEqual(question);
    expect(TeamQuestionSchema.safeParse({ ...question, forWhom: { name: "Rui" } }).success).toBe(false);
  });

  it("hides the conversation from a call that does not say who looks", () =>
  {
    expect(ListTeamQuestionsSchema.parse(reference)).toEqual({ ...reference, role: "OTHER" });
    expect(ListTeamQuestionsSchema.safeParse({ ...reference, role: "ADMIN" }).success).toBe(false);
  });

  it("takes an answer that says something", () =>
  {
    const answer = { ...reference, questionId: question.questionId };
    expect(AnswerTeamQuestionSchema.safeParse({ ...answer, text: "Yes, until noon." }).success).toBe(true);
    expect(AnswerTeamQuestionSchema.safeParse({ ...answer, text: "  " }).success).toBe(false);
  });
});
