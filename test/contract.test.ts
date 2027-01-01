import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  type Action,
  AddedRuleSchema,
  AddGroupMemberSchema,
  AddKnowledgeSourceSchema,
  AddRuleSchema,
  AgentNumberSchema,
  AgentPageSchema,
  AgentSchema,
  AgentSummariesSchema,
  AnswerQuestionSchema,
  AppNoticesSchema,
  ApprovalSchema,
  ApprovalStatusSchema,
  CancelRequestSchema,
  ChangeAgentSchema,
  ChangeAppSchema,
  ChangeGroupParticipationSchema,
  ChangeKnowledgeSourceSchema,
  ChangePersonProfileSchema,
  ChangeRequestSchema,
  ChangeRuleSchema,
  ChangeTenantSchema,
  ConfirmObjectiveSchema,
  ConnectedNumberSchema,
  CreateAgentSchema,
  CreateAppSchema,
  CreatedKeySchema,
  CreateGroupSchema,
  CreateTenantSchema,
  DecideStatementSchema,
  DeleteGroupSchema,
  ErasePersonSchema,
  EraseTenantPersonSchema,
  FindPersonSchema,
  FinishOrCancelWorkSchema,
  GetGroupSchema,
  GetWorkSchema,
  GroupDetailsSchema,
  GroupPageSchema,
  IdentifyPersonSchema,
  InstalledCapabilityListSchema,
  KnowledgeSourceListSchema,
  ListGroupsSchema,
  ListOutboxEventsSchema,
  ListWorkSchema,
  NameApproverSchema,
  OutboxEventNameSchema,
  OutboxEventPageSchema,
  OutboxEventSchema,
  PersonalitySchema,
  PersonProfileSchema,
  ProveAddressSchema,
  ReceivedAgentNumberSchema,
  ReceivedAgentPageSchema,
  ReceivedAgentSchema,
  ReceivedAgentSummariesSchema,
  ReceivedApprovalSchema,
  ReceivedConnectedNumberSchema,
  ReceivedCreatedKeySchema,
  ReceivedGroupDetailsSchema,
  ReceivedGroupPageSchema,
  ReceivedInstalledCapabilityListSchema,
  ReceivedKnowledgeSourceListSchema,
  type ReceivedOutboxEvent,
  ReceivedOutboxEventPageSchema,
  ReceivedOutboxEventSchema,
  ReceivedPersonProfileSchema,
  ReceivedRuleListSchema,
  ReceivedStudySchema,
  ReceivedTenantPageSchema,
  ReceivedTenantSchema,
  RemoveGroupMemberSchema,
  RenameGroupSchema,
  RequestGroupQuietNoticeSchema,
  RequestSchema,
  ReturnConversationSchema,
  RuleListSchema,
  StartStudySchema,
  StudySchema,
  SummarizeAgentsSchema,
  TenantPageSchema,
  TenantSchema,
} from "../src/domain/entities/contract/index.ts";
import { UnknownValueSchema } from "../src/domain/entities/contract/values.ts";
import agents from "./fixtures/contract-0.4.0/agents.json" with { type: "json" };
import events from "./fixtures/contract-0.4.0/events.json" with { type: "json" };
import inputs from "./fixtures/contract-0.4.0/inputs.json" with { type: "json" };

interface PublishedAddress
{
  readonly channel: string;
  readonly address: string;
}

interface PublishedAgent
{
  readonly answeredNumbers: readonly PublishedAddress[];
}

/** What an agent of after 0.6.0 says besides, of the documents and links that people ask it to keep (#271). */
const keptDocuments = { keptDocuments: false, keptDocumentsLimit: 50 };

/**
 * An agent of the 0.4.0 fixtures as the version 0.6.0 answers it: with the people whom it answers, each with their
 * number, instead of the numbers alone (#255). The fixtures stay as they were published.
 */
function withAnsweredPeople<T extends PublishedAgent>({ answeredNumbers, ...agent }: T)
{
  const answeredPeople = answeredNumbers.map((address, index) => ({
    personId: `0199a000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`,
    externalPersonId: null,
    name: null,
    addresses: [address],
  }));
  return { ...agent, answeredPeople, ...keptDocuments, sitesByConversation: false };
}

/** What an agent says of its spending besides, as from the version after 0.6.0 (#280). */
const spending = { spendingLimitPeriod: "TOTAL", spentThisMonthUsd: 0 } as const;
const currentAgent = { ...withAnsweredPeople(agents.agent), ...spending };
const agentInSetup = { ...withAnsweredPeople(agents.agentInSetup), ...spending };

/**
 * Every kind of input of the version 0.4.0. Once it is published they are never edited, and the version 0.6.0 still
 * accepts all of them: none of them has the agent's numbers or a phone of the team, which it changed.
 */
const acceptedInputs: readonly [string, z.ZodType, unknown][] = [
  ["agent", CreateAgentSchema, inputs.createAgent],
  ["change of an agent", ChangeAgentSchema, agents.change],
  ["critical finding", RequestSchema, inputs.requests.criticalFinding],
  ["quotes", RequestSchema, inputs.requests.quotes],
  ["conversation", RequestSchema, inputs.requests.conversation],
  ["fact", RequestSchema, inputs.requests.fact],
  ["change", ChangeRequestSchema, inputs.changeRequest],
  ["cancel", CancelRequestSchema, inputs.cancelRequest],
  ["answer", AnswerQuestionSchema, inputs.answerQuestion[0]],
  ["unknown answer", AnswerQuestionSchema, inputs.answerQuestion[1]],
  ["confirmed", ConfirmObjectiveSchema, inputs.confirmObjective[0]],
  ["not confirmed", ConfirmObjectiveSchema, inputs.confirmObjective[1]],
  ["get work", GetWorkSchema, inputs.getWork],
  ["list work", ListWorkSchema, inputs.listWork],
  ["list groups", ListGroupsSchema, inputs.listGroups],
  ["finish or cancel", FinishOrCancelWorkSchema, inputs.finishOrCancelWork],
  ["join addresses", IdentifyPersonSchema, inputs.identifyPerson[0]],
  ["give an id", IdentifyPersonSchema, inputs.identifyPerson[1]],
  ["erase by the app's id", ErasePersonSchema, inputs.erasePerson[0]],
  ["erase by the Runtime's id", ErasePersonSchema, inputs.erasePerson[1]],
  ["list events", ListOutboxEventsSchema, inputs.listOutboxEvents],
];

/** How the version before WITHDRAWN reads an approval. */
const PreviousApprovalSchema = ReceivedApprovalSchema.extend({
  status: ApprovalStatusSchema.exclude(["WITHDRAWN"]).or(UnknownValueSchema),
});
/** The events that have no fixture. */
const agentEvent = {
  id: "0199a000-0000-7000-8000-000000000090",
  externalTenantId: "clinic-1",
  externalAgentId: "reception",
  createdAt: "2026-12-24T12:00:00Z",
  workId: null,
  externalRequestId: null,
  sequence: null,
};
const welcome = {
  kind: "MESSAGE",
  externalTenantId: "clinic-1",
  externalAgentId: "reception",
  externalRequestId: "welcome-ana",
  person: { externalPersonId: "ana" },
  texts: { "pt-BR": "Olá, Ana!\n\nBem-vinda.", en: "Hello, Ana!" },
};
const talkedWith = {
  ...agentEvent,
  event: "TALKED_WITH",
  payload: {
    talked: { externalPersonId: "dr-ana" },
    forPerson: { personId: "0199a000-0000-7000-8000-000000000002" },
    groupId: null,
  },
};
const contactChecked = {
  ...agentEvent,
  event: "CONTACT_CHECKED",
  payload: { person: { externalPersonId: "dr-leo" }, address: "+550000000002", result: "REGISTERED" },
};
const withTeam = {
  ...agentEvent,
  event: "CONVERSATION_WITH_TEAM",
  payload: {
    conversationId: "0199a000-0000-7000-8000-000000000060",
    withWhom: { person: { externalPersonId: "dr-ana" } },
    cause: "HANDOVER",
    summary: "Ana wants to move her appointment to Friday.",
  },
};
const doNotContact = {
  ...agentEvent,
  event: "DO_NOT_CONTACT",
  payload: { person: { externalPersonId: "dr-rui" } },
};
const addressProven = {
  ...agentEvent,
  event: "ADDRESS_PROVEN",
  payload: {
    person: { externalPersonId: "dr-rui" },
    address: { channel: "WHATSAPP", address: "+550000000009" },
    currentPerson: { personId: "0199a000-0000-7000-8000-000000000002" },
    openWorkIds: ["0199a000-0000-7000-8000-000000000050"],
  },
};
const back = {
  ...agentEvent,
  event: "CONVERSATION_BACK",
  payload: { conversationId: "0199a000-0000-7000-8000-000000000060", cause: "TEAM_MESSAGE" },
};
const memberJoined = {
  ...agentEvent,
  event: "GROUP_MEMBER_JOINED",
  payload: {
    groupId: "account-1:120363000000000001@g.us",
    groupName: "Family",
    person: { personId: "0199a000-0000-7000-8000-000000000002", externalPersonId: "dr-rui" },
    sourceMessageId: "0199a000-0000-7000-8000-000000000070",
    firstMember: true,
    newPerson: false,
    talkedInPrivate: false,
    personalAccount: false,
    participation: "PARTICIPATE",
  },
};
const numberStopped = { ...agentEvent, event: "NUMBER_STOPPED", payload: { reason: "UNLINKED" } };
const groupQuiet = {
  ...agentEvent,
  event: "GROUP_QUIET",
  payload: { groupId: "account-1:120363000000000001@g.us" },
};
const { externalAgentId: _agent, ...tenantEvent } = agentEvent;
const appTried = { ...tenantEvent, event: "APP_TRIED", payload: {} };
const participantChanged = {
  ...agentEvent,
  workId: "0199a000-0000-7000-8000-000000000050",
  externalRequestId: "finding-881",
  sequence: 4,
  event: "PARTICIPANT_CHANGED",
  payload: {
    forWhom: { person: { externalPersonId: "dr-rui" } },
    participant: {
      person: {
        personId: "0199a000-0000-7000-8000-000000000002",
        externalPersonId: "dr-leo",
        name: "Dr. Leo",
        address: { channel: "WHATSAPP", address: "+550000000002" },
      },
      status: "REPLIED",
      contactedAt: "2026-12-24T17:13:00Z",
      firstReplyAt: "2026-12-24T17:15:00Z",
      chosen: true,
      outcome: null,
    },
  },
};
const approvalRequested = {
  ...participantChanged,
  event: "APPROVAL_REQUESTED",
  payload: {
    forWhom: { groupId: "group-on-duty" },
    approval: {
      approvalId: "0199a000-0000-7000-8000-000000000080",
      action: "accept_quote",
      description: "Accept the painter's quote of R$ 1,800",
      status: "PENDING",
      requestedAt: "2026-12-24T12:00:00Z",
      waitingFor: participantChanged.payload.participant.person,
      decidedAt: null,
      decidedBy: null,
    },
  },
};
/** Which agents use a rule or a source, and whether it is accepted. */
const usedBy = [
  [null, true],
  [["reception"], true],
  [["reception", "billing"], true],
  [[], false],
  [["reception", "reception"], false],
] as const;
const AnyObjectSchema = z.record(z.string(), z.unknown());
type UnknownEvent = Extract<ReceivedOutboxEvent, Record<"event", "UNKNOWN">>;

const finding = inputs.requests.criticalFinding;
const fact = inputs.requests.fact;

function accepts(schema: z.ZodType, value: unknown): boolean
{
  return schema.safeParse(value).success;
}

function eventNamed(name: string): (typeof events)[number]
{
  const event = events.find((candidate) => candidate.event === name);
  if (event === undefined) throw new Error(`No fixture of ${name}`);
  return event;
}

/** The same value with a field that no version knows in every object of it. */
function withNewFields(value: unknown): unknown
{
  if (Array.isArray(value)) return value.map(withNewFields);
  if (typeof value !== "object" || value === null) return value;
  return {
    ...Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, withNewFields(nested)])),
    addedLater: true,
  };
}

/** An object schema whose deepest object is at `depth`. */
function schemaOfDepth(depth: number): unknown
{
  let nested: unknown = {};
  for (let level = depth; level > 2; level -= 1) nested = { not: nested };
  return { type: "object", not: nested };
}

/** An object schema of exactly `bytes` bytes. */
function schemaOfBytes(bytes: number): unknown
{
  const empty = JSON.stringify({ type: "object", title: "" }).length;
  return { type: "object", title: "x".repeat(bytes - empty) };
}

describe("What an app sends", () =>
{
  it.each(acceptedInputs)("accepts the 0.4.0 %s and refuses a misspelled field", (_name, schema, input) =>
  {
    expect(schema.safeParse(input).error).toBeUndefined();
    expect(accepts(schema, { ...AnyObjectSchema.parse(input), misspelled: true })).toBe(
      false,
    );
  });

  it("changes the name of a person, their time zone or both, and nothing else", () =>
  {
    const person = {
      externalTenantId: "home",
      externalAgentId: "reception",
      person: { externalPersonId: "ana" },
    };
    const byRuntimesId = { ...person, person: { personId: "01900000-0000-7000-8000-000000000001" } };
    for (const change of [{ name: "Ana" }, { timeZone: "Europe/Lisbon" }])
    {
      expect(ChangePersonProfileSchema.parse({ ...person, ...change })).toEqual({ ...person, ...change });
      expect(accepts(ChangePersonProfileSchema, { ...byRuntimesId, ...change })).toBe(true);
    }
    expect(accepts(ChangePersonProfileSchema, person)).toBe(false);
    expect(accepts(ChangePersonProfileSchema, { ...person, name: " " })).toBe(false);
    expect(accepts(ChangePersonProfileSchema, { ...person, timeZone: "+03:00" })).toBe(false);
    expect(accepts(ChangePersonProfileSchema, { ...person, name: "Ana", addresses: [] })).toBe(false);
  });

  it("names a group and people already known, and lists each person once", () =>
  {
    const group = {
      externalTenantId: "home",
      externalAgentId: "reception",
      groupId: "01900000-0000-7000-8000-000000000002",
    };
    const ana = { externalPersonId: "ana" };
    const created = {
      externalTenantId: "home",
      externalAgentId: "reception",
      name: "Family",
      members: [ana],
    };
    expect(CreateGroupSchema.parse(created)).toEqual(created);
    expect(accepts(CreateGroupSchema, { ...created, members: [] })).toBe(false);
    expect(accepts(CreateGroupSchema, { ...created, members: [ana, ana] })).toBe(false);
    expect(accepts(CreateGroupSchema, { ...created, members: [{ ...ana, name: "Ana" }] })).toBe(false);
    expect(accepts(RenameGroupSchema, { ...group, name: "Family" })).toBe(true);
    expect(accepts(RenameGroupSchema, group)).toBe(false);
    for (const participation of ["BLOCKED", "OBSERVE", "PARTICIPATE"])
    {
      expect(accepts(ChangeGroupParticipationSchema, { ...group, participation })).toBe(true);
    }
    for (const change of [{}, { participation: "SILENT" }, { participation: null }])
    {
      expect(accepts(ChangeGroupParticipationSchema, { ...group, ...change })).toBe(false);
    }
    expect(accepts(RequestGroupQuietNoticeSchema, { ...group, afterSeconds: 600 })).toBe(true);
    for (const afterSeconds of [undefined, 0, -1, 1.5, "600", 2 ** 31])
    {
      expect(accepts(RequestGroupQuietNoticeSchema, { ...group, afterSeconds })).toBe(false);
    }
    for (const schema of [AddGroupMemberSchema, RemoveGroupMemberSchema])
    {
      expect(accepts(schema, { ...group, person: ana })).toBe(true);
      expect(accepts(schema, group)).toBe(false);
    }
    for (const schema of [GetGroupSchema, DeleteGroupSchema])
    {
      expect(accepts(schema, group)).toBe(true);
      expect(accepts(schema, { ...group, person: ana })).toBe(false);
    }
    expect(accepts(ReturnConversationSchema, group)).toBe(true);
    expect(
      accepts(ReturnConversationSchema, {
        externalTenantId: "home",
        externalAgentId: "reception",
        person: ana,
      }),
    ).toBe(true);
    expect(accepts(ReturnConversationSchema, { ...group, person: ana })).toBe(false);
    expect(accepts(ReturnConversationSchema, { externalTenantId: "home", externalAgentId: "reception" }))
      .toBe(false);
    expect(accepts(ListGroupsSchema, { externalTenantId: "home", externalAgentId: "reception", person: ana }))
      .toBe(true);
    const address = { channel: "WHATSAPP", address: "+550000000001" };
    expect(accepts(FindPersonSchema, { externalTenantId: "home", externalAgentId: "reception", address }))
      .toBe(true);
  });

  it("asks for the proof of an address in a text that says the code, and confirms it to who has the address", () =>
  {
    const person = { externalPersonId: "ana" };
    const address = { channel: "WHATSAPP", address: "+550000000001" };
    const proof = {
      externalTenantId: "home",
      externalAgentId: "reception",
      person,
      address,
      text: "Send {code} from {number}.",
    };
    expect(ProveAddressSchema.parse(proof)).toEqual(proof);
    expect(accepts(ProveAddressSchema, { ...proof, text: "Send the code." })).toBe(false);
    expect(accepts(ProveAddressSchema, withNewFields(proof))).toBe(false);
    const identified = {
      externalTenantId: "home",
      externalAgentId: "reception",
      person,
      addresses: [address],
      confirmationText: "This number is yours now.",
    };
    expect(IdentifyPersonSchema.parse(identified)).toEqual(identified);
    expect(accepts(IdentifyPersonSchema, { ...identified, confirmationText: " " })).toBe(false);
  });

  it("identifies someone by the app's own id alone, and by nothing else without an address", () =>
  {
    const call = {
      externalTenantId: "home",
      externalAgentId: "reception",
      person: { externalPersonId: "dora" },
    };
    expect(IdentifyPersonSchema.parse(call)).toEqual(call);
    expect(accepts(IdentifyPersonSchema, { ...call, addresses: [], registered: true })).toBe(true);
    for (const addresses of [undefined, []])
    {
      const person = { personId: "0199a000-0000-7000-8000-000000000001" };
      expect(accepts(IdentifyPersonSchema, { ...call, person, addresses })).toBe(false);
      expect(accepts(IdentifyPersonSchema, { ...call, person: {}, addresses })).toBe(false);
      expect(accepts(IdentifyPersonSchema, { ...call, addresses, confirmationText: "Oi" })).toBe(false);
    }
  });

  it("registers someone made up to try an agent only by an id of its own, and with nothing else", () =>
  {
    const trial = {
      externalTenantId: "clinic-1",
      externalAgentId: "reception",
      externalPersonId: "trial-ana",
      trial: true,
    };
    expect(IdentifyPersonSchema.parse(trial)).toEqual(trial);
    for (
      const wrong of [
        { trial: false },
        { externalPersonId: undefined },
        { addresses: [{ channel: "WHATSAPP", address: "+5545000000001" }] },
        { personId: "0199a000-0000-7000-8000-000000000072" },
        { registered: true },
      ]
    ) expect(accepts(IdentifyPersonSchema, { ...trial, ...wrong })).toBe(false);
    const known = {
      externalTenantId: "clinic-1",
      externalAgentId: "reception",
      person: { externalPersonId: "ana" },
    };
    expect(accepts(IdentifyPersonSchema, { ...known, trial: true })).toBe(false);
  });

  it("answers a group that an older app still reads after it grows", () =>
  {
    const member = {
      personId: "01900000-0000-7000-8000-000000000001",
      externalPersonId: "ana",
      name: "Ana",
      joinedAt: "2026-12-24T12:00:00.000Z",
    };
    const group = { groupId: "01900000-0000-7000-8000-000000000002", name: "Family", members: [member] };
    expect(GroupDetailsSchema.parse(group)).toEqual(group);
    expect(accepts(GroupDetailsSchema, withNewFields(group))).toBe(false);
    expect(ReceivedGroupDetailsSchema.parse(withNewFields(group))).toEqual(group);
  });

  it("answers a profile that an older app still reads after it grows", () =>
  {
    const profile = {
      personId: "01900000-0000-7000-8000-000000000001",
      externalPersonId: null,
      name: "Ana",
      timeZone: null,
    };
    expect(PersonProfileSchema.parse(profile)).toEqual(profile);
    expect(accepts(PersonProfileSchema, { ...profile, addedLater: true })).toBe(false);
    expect(ReceivedPersonProfileSchema.parse({ ...profile, addedLater: true })).toEqual(profile);
  });

  it("fills in the defaults of a request, and an action that says nothing needs an OK", () =>
  {
    const action = { name: "book", description: "Book the room" };
    expect(RequestSchema.parse({ ...fact, actions: [action] })).toEqual({
      ...fact,
      urgency: "NORMAL",
      validOutsideHours: false,
      needsAppConfirmation: false,
      actions: [{ ...action, approval: "REQUIRED" }],
    });
    expectTypeOf<Action["approval"]>().toEqualTypeOf<"FREE" | "REQUIRED">();
  });

  it("carries a goal or a fact, according to its kind", () =>
  {
    expect(accepts(RequestSchema, { ...fact, kind: "OBJECTIVE" })).toBe(false);
    expect(accepts(RequestSchema, { ...finding, fact: "It is overdue." })).toBe(false);
  });

  it("carries a message word for word, in up to 10 languages, for one person", () =>
  {
    const message = welcome;
    expect(RequestSchema.parse(message)).toEqual({ ...message, urgency: "NORMAL", validOutsideHours: false });
    const languages = ["pt-BR", "en", "es", "fr", "de", "it", "nl", "sv", "da", "fi", "pl"];
    const textsIn = (locales: readonly string[]) =>
      Object.fromEntries(locales.map((locale) => [locale, "Hi"]));
    expect(accepts(RequestSchema, { ...message, texts: textsIn(languages.slice(0, 10)) })).toBe(true);
    expect(accepts(RequestSchema, { ...message, texts: textsIn(languages) })).toBe(false);
    expect(accepts(RequestSchema, { ...message, texts: {} })).toBe(false);
    expect(accepts(RequestSchema, { ...message, texts: { pt_BR: "Olá" } })).toBe(false);
    expect(accepts(RequestSchema, { ...message, texts: { en: " " } })).toBe(false);
    expect(accepts(RequestSchema, { ...message, goal: "Welcome Ana" })).toBe(false);
    expect(accepts(RequestSchema, { ...message, validOutsideHours: true })).toBe(false);
    expect(accepts(RequestSchema, { ...message, urgency: "HIGH", validOutsideHours: true })).toBe(true);
  });

  it("carries a message to one person or to one group, and never to both or to nobody", () =>
  {
    const { person, ...toNobody } = welcome;
    const toGroup = { ...toNobody, groupId: "account:chat@g.us" };
    expect(RequestSchema.parse(toGroup)).toEqual({ ...toGroup, urgency: "NORMAL", validOutsideHours: false });
    expect(accepts(RequestSchema, { ...toGroup, person })).toBe(false);
    expect(accepts(RequestSchema, toNobody)).toBe(false);
    expect(accepts(RequestSchema, { ...toGroup, groupId: "" })).toBe(false);
  });

  it("gives the answer to a goal's question to one group, and to no fact, message or change", () =>
  {
    const answersBelongTo = { groupId: "account:chat@g.us" };
    for (const kind of ["OBJECTIVE", "CONVERSATION"])
    {
      expect(RequestSchema.parse({ ...finding, kind, answersBelongTo })).toMatchObject({
        kind,
        answersBelongTo,
      });
      expect(accepts(RequestSchema, { ...finding, kind, answersBelongTo: { groupId: "" } })).toBe(false);
      expect(
        accepts(RequestSchema, { ...finding, kind, answersBelongTo: { ...answersBelongTo, text: "Hi" } }),
      )
        .toBe(false);
    }
    expect(accepts(RequestSchema, { ...fact, answersBelongTo })).toBe(false);
    expect(accepts(RequestSchema, { ...welcome, answersBelongTo })).toBe(false);
    expect(accepts(ChangeRequestSchema, { ...inputs.changeRequest, answersBelongTo })).toBe(false);
  });

  it("changes only the fields given, with no default", () =>
  {
    expect(ChangeRequestSchema.parse(inputs.changeRequest)).toEqual(inputs.changeRequest);
    const { externalTenantId, externalAgentId, externalRequestId } = inputs.changeRequest;
    expect(accepts(ChangeRequestSchema, { externalTenantId, externalAgentId, externalRequestId })).toBe(
      false,
    );
    expect(accepts(ChangeRequestSchema, { ...inputs.changeRequest, goal: "One", fact: "Two" })).toBe(false);
    expect(accepts(ChangeRequestSchema, { ...inputs.changeRequest, kind: "FACT" })).toBe(false);
  });

  it("changes only the fields given of an agent, and never brings a default back", () =>
  {
    const { externalTenantId, externalAgentId } = agents.change;
    const change = { externalTenantId, externalAgentId, name: "Reception" };
    expect(ChangeAgentSchema.parse(change)).toEqual(change);
    expect(ChangeAgentSchema.parse(agents.change)).toEqual(agents.change);
    expect(accepts(ChangeAgentSchema, { externalTenantId, externalAgentId })).toBe(false);
    expect(accepts(ChangeAgentSchema, { externalTenantId, externalAgentId, status: "PAUSED" })).toBe(false);
  });

  it.each([
    ["personality", true],
    ["retentionDays", true],
    ["approvalRequirements", true],
    ["appAnswerMinutes", true],
    ["maximumActiveContacts", true],
    ["groupWorkDecidedBy", true],
    ["speaksFor", true],
    ["memoryExcludedSubjects", true],
    ["workEnabled", true],
    ["memoryEnabled", true],
    ["personalAccountsEnabled", true],
    ["keptDocuments", true],
    ["keptDocumentsLimit", true],
    ["sitesByConversation", true],
    ["agentDataPeople", true],
    ["groupsEnabled", true],
    ["groupSpeaksBySelf", true],
    ["approvalEnabled", true],
    ["answersStrangers", true],
    ["answers", true],
    ["teamHours", true],
    ["notFoundPlace", true],
    ["open", true],
    ["answeredPeople", true],
    ["spendingLimitUsd", true],
    ["webDailyMessageLimit", true],
    ["services", true],
    ["capabilities", false],
    ["name", false],
    ["contactHours", false],
    ["timeZone", false],
    ["locale", false],
    ["status", false],
  ])("removes %s of an agent with null: %s", (field, accepted) =>
  {
    const change = { externalTenantId: "hospital-1", externalAgentId: "reception", [field]: null };
    expect(accepts(ChangeAgentSchema, change)).toBe(accepted);
  });

  it("lists the people whom the agent answers by their ids or an address, and no longer by numbers", () =>
  {
    const reference = { externalTenantId: "hospital-1", externalAgentId: "reception" };
    const phone = { channel: "WHATSAPP", address: "+5520080000001" };
    const withoutNinthDigit = { channel: "WHATSAPP", address: "+552080000001" };
    const answeredPeople = [
      phone,
      withoutNinthDigit,
      phone,
      { externalPersonId: "ana" },
      { personId: "01900000-0000-7000-8000-000000000001" },
    ];
    expect(ChangeAgentSchema.parse({ ...reference, answeredPeople })).toEqual({
      ...reference,
      answeredPeople,
    });
    expect(CreateAgentSchema.parse({ ...inputs.createAgent, answeredPeople })).toMatchObject({
      answeredPeople,
    });
    for (
      const wrong of [[{ channel: "WHATSAPP" }], [{ personId: "1" }], [{ ...phone, externalPersonId: "ana" }]]
    )
    {
      expect(accepts(ChangeAgentSchema, { ...reference, answeredPeople: wrong })).toBe(false);
    }
    expect(accepts(ChangeAgentSchema, { ...reference, answeredNumbers: [phone] })).toBe(false);
    expect(accepts(CreateAgentSchema, { ...inputs.createAgent, answeredPeople: null })).toBe(false);
  });

  it("changes one capability of an agent without naming the others", () =>
  {
    for (const groups of [{ enabled: true, settings: { when: ["CALLED"] } }, { enabled: false }])
    {
      const change = {
        externalTenantId: "hospital-1",
        externalAgentId: "reception",
        capabilities: { groups },
      };
      expect(ChangeAgentSchema.parse(change)).toEqual(change);
    }
  });

  it("takes the customer's rule of a capability whole or refuses it", () =>
  {
    const accepted = (rule: unknown) =>
      accepts(ChangeAgentSchema, {
        externalTenantId: "bakery",
        externalAgentId: "reception",
        capabilities: { "follow-up": { enabled: true, rule } },
      });
    expect(["Twice more, once a day", "a".repeat(1000), null].map(accepted)).toEqual([true, true, true]);
    expect(["a".repeat(1001), "", " \n", 3].map(accepted)).toEqual([false, false, false, false]);
  });

  it("reads the installed capabilities of an agent, also what a newer Runtime added", () =>
  {
    const followUp = {
      name: "follow-up",
      needsWork: true,
      enabled: false,
      rule: "Twice more, once a day",
      appliedSettings: { maximumAttempts: 3, pauses: { from: "12:00", to: "13:00" } },
    };
    const images = { name: "images", needsWork: false, enabled: true, rule: null };
    const list = { capabilities: [followUp, images] };
    expect(InstalledCapabilityListSchema.parse(list)).toEqual(list);
    const newer = { capabilities: [{ ...followUp, addedLater: 1 }, images], addedLater: true };
    expect(accepts(InstalledCapabilityListSchema, newer)).toBe(false);
    expect(ReceivedInstalledCapabilityListSchema.parse(newer)).toEqual(list);
  });

  it("says once whom the agent answers", () =>
  {
    for (
      const [schema, base] of [
        [CreateAgentSchema, inputs.createAgent],
        [ChangeAgentSchema, { externalTenantId: "hospital-1", externalAgentId: "reception" }],
      ] as const
    )
    {
      expect(accepts(schema, { ...base, answers: "REGISTERED" })).toBe(true);
      expect(accepts(schema, { ...base, answersStrangers: true })).toBe(true);
      expect(accepts(schema, { ...base, answers: "ANYONE", answersStrangers: true })).toBe(false);
      expect(accepts(schema, { ...base, answers: "OUTSIDE_TEAM_HOURS" })).toBe(false);
    }
  });

  it.each([
    [{ kind: "TEAM" }, true],
    [{ kind: "PHONE", number: "+55 11 00000-0001" }, true],
    [{ kind: "PHONE", number: "+1 (555) 010-0001" }, true],
    [{ kind: "PHONE", number: "11 90000-0001" }, false],
    [{ kind: "PHONE", number: "+55 call us" }, false],
    [{ kind: "LINK", url: "https://acme.example/contact" }, true],
    [{ kind: "LINK", url: "mailto:help@acme.example" }, false],
    [{ kind: "LINK", url: "acme.example" }, false],
    [{ kind: "TEAM", number: "+55 11 00000-0001" }, false],
    [{ kind: "PHONE" }, false],
  ])("sends a person whose question has no answer to %j: %s", (notFoundPlace, accepted) =>
  {
    expect(accepts(CreateAgentSchema, { ...inputs.createAgent, notFoundPlace })).toBe(accepted);
    const agent = { externalTenantId: "bakery", externalAgentId: "reception", notFoundPlace };
    expect(accepts(ChangeAgentSchema, agent)).toBe(accepted);
  });

  it("changes an agent's personality field by field, and says what changes", () =>
  {
    const agent = { externalTenantId: "bakery", externalAgentId: "reception" };
    // A field that PersonalitySchema gains can be changed too.
    for (const field of Object.keys(PersonalitySchema.shape))
    {
      expect(accepts(ChangeAgentSchema, { ...agent, personality: { [field]: null } }), field).toBe(
        true,
      );
    }
    for (const personality of [null, { name: "Bia" }, { name: "Bia", tone: null }])
    {
      expect(accepts(ChangeAgentSchema, { ...agent, personality })).toBe(true);
    }
    for (const personality of [{}, { name: "" }, { voice: "low" }])
    {
      expect(accepts(ChangeAgentSchema, { ...agent, personality })).toBe(false);
    }
  });

  it("creates an agent with its name alone, and leaves its setup only when told", () =>
  {
    const agent = { externalTenantId: "bakery", externalAgentId: "reception" };
    expect(accepts(CreateAgentSchema, { ...agent, name: "Reception" })).toBe(true);
    expect(accepts(CreateAgentSchema, agent)).toBe(false);
    expect(accepts(CreateAgentSchema, { ...agent, name: "Reception", status: "ACTIVE" })).toBe(false);
    for (
      const [change, accepted] of [
        [{ leaveSetup: true }, true],
        [{ leaveSetup: true, timeZone: "America/Sao_Paulo", locale: "pt-BR" }, true],
        [{ leaveSetup: false }, false],
        [{ status: "ACTIVE" }, true],
        [{ status: "INACTIVE" }, true],
        [{ status: "SETUP" }, false],
        [{ services: ["providers"] }, true],
        [{ services: ["providers", "providers"] }, false],
        [{}, false],
      ] as const
    )
    {
      expect(accepts(ChangeAgentSchema, { ...agent, ...change }), JSON.stringify(change)).toBe(accepted);
    }
  });

  it("sums up between one and fifty agents of a tenant at once, each named once", () =>
  {
    const ids = Array.from({ length: 51 }, (_, index) => `agent-${String(index)}`);
    for (
      const [externalAgentIds, accepted] of [
        [ids.slice(0, 1), true],
        [ids.slice(0, 50), true],
        [ids, false],
        [[], false],
        [["reception", "reception"], false],
      ] as const
    )
    {
      expect(accepts(SummarizeAgentsSchema, { externalTenantId: "bakery", externalAgentIds })).toBe(accepted);
      expect(accepts(SummarizeAgentsSchema, { externalAgentIds })).toBe(false);
    }
  });

  it("reads what a newer Runtime added to the summary of an agent", () =>
  {
    const summary = { agent: currentAgent, workInProgress: 0, activeToday: 0, hasConversations: false };
    expect(AgentSummariesSchema.parse({ summaries: [summary] })).toEqual({ summaries: [summary] });
    const newer = {
      summaries: [{ ...summary, agent: { ...currentAgent, status: "ENDING" }, waiting: [] }],
    };
    expect(accepts(AgentSummariesSchema, newer)).toBe(false);
    expect(ReceivedAgentSummariesSchema.parse(newer)).toEqual({
      summaries: [{ ...summary, agent: { ...currentAgent, status: "UNKNOWN" } }],
    });
  });

  it("changes and tells every setting of an agent", () =>
  {
    const settings = Object.keys(CreateAgentSchema.shape);
    expect(Object.keys(ChangeAgentSchema.shape).sort())
      .toEqual([...settings, "status", "leaveSetup"].sort());
    const told = [
      "status",
      "createdAt",
      "wroteWhileOff",
      "onAt",
      "owners",
      "lastUnknownNumber",
      "workInProgress",
      "spentUsd",
      "spentThisMonthUsd",
    ];
    expect(Object.keys(AgentSchema.shape).sort()).toEqual([...settings, ...told].sort());
    expect(Object.keys(ReceivedAgentSchema.shape).sort()).toEqual([...settings, ...told].sort());
  });

  it("takes a maximum to spend of zero or more, of a tenant or one agent, and null only to remove it", () =>
  {
    const tenant = { externalTenantId: "bakery", name: "Bakery" };
    const agent = { ...tenant, externalAgentId: "reception" };
    for (
      const [creates, changes, named] of [
        [CreateTenantSchema, ChangeTenantSchema, tenant],
        [CreateAgentSchema, ChangeAgentSchema, agent],
      ] as const
    )
    {
      for (
        const [spendingLimitUsd, accepted] of [[0, true], [5, true], [0.25, true], [-1, false], ["5", false]]
      )
      {
        expect(accepts(creates, { ...named, spendingLimitUsd })).toBe(accepted);
        expect(accepts(changes, { ...named, spendingLimitUsd })).toBe(accepted);
      }
      expect(accepts(creates, { ...named, spendingLimitUsd: null })).toBe(false);
      expect(accepts(changes, { ...named, spendingLimitUsd: null })).toBe(true);
      for (
        const [spendingLimitPeriod, accepted] of [
          ["TOTAL", true],
          ["MONTH", true],
          ["WEEK", false],
          [null, false],
        ]
      )
      {
        expect(accepts(creates, { ...named, spendingLimitUsd: 5, spendingLimitPeriod })).toBe(accepted);
        expect(accepts(changes, { ...named, spendingLimitUsd: 5, spendingLimitPeriod })).toBe(accepted);
      }
    }
  });

  it("keeps the owners in the tenant, each once and always with an address", () =>
  {
    const anaPhone = { channel: "WHATSAPP", address: "+5520080000001" };
    const ruiPhone = { channel: "WHATSAPP", address: "+5520080000002" };
    const ana = { externalPersonId: "ana", name: "Ana", addresses: [anaPhone] };
    const rui = { externalPersonId: "rui", addresses: [ruiPhone] };
    const tenant = {
      externalTenantId: "bakery",
      name: "Bakery",
      owners: [ana, rui],
      spendingLimitUsd: null,
      spendingLimitPeriod: "TOTAL",
      spentUsd: 1.5,
      spentThisMonthUsd: 0.5,
      createdAt: "2026-12-29T12:00:00Z",
    };
    expect(TenantSchema.parse(tenant)).toEqual(tenant);
    expect(accepts(TenantSchema, withNewFields(tenant))).toBe(false);
    expect(ReceivedTenantSchema.parse(withNewFields(tenant))).toEqual(tenant);
    const { spendingLimitPeriod: _period, spentThisMonthUsd: _month, ...before } = tenant;
    expect(ReceivedTenantSchema.parse(before)).toEqual(before);
    const withoutAddresses = { ...tenant, owners: [{ ...ana, addresses: [] }] };
    expect(TenantSchema.parse(withoutAddresses)).toEqual(withoutAddresses);
    expect(ReceivedTenantSchema.parse(withoutAddresses)).toEqual(withoutAddresses);
    for (
      const [owners, accepted] of [
        [[ana, rui], true],
        [[], true],
        [null, true],
        [[ana, { ...ana, addresses: rui.addresses }], false],
        [[{ externalPersonId: "ana" }], false],
        [[{ ...ana, addresses: [] }], false],
        [[{ externalPersonId: "ana", phone: anaPhone.address }], false],
        [[{ addresses: ana.addresses }], false],
      ] as const
    )
    {
      expect(accepts(ChangeTenantSchema, { externalTenantId: "bakery", owners })).toBe(accepted);
    }
    expect(accepts(ChangeTenantSchema, { externalTenantId: "bakery" })).toBe(false);
    expect(accepts(CreateTenantSchema, { externalTenantId: "bakery", name: "Bakery", owners: [ana] })).toBe(
      true,
    );
  });

  it("reads the tenants of a platform and the agents of a tenant, in pages", () =>
  {
    const before = { tenants: [{ externalTenantId: "bakery", name: "Bakery" }], next: null };
    const tenants = {
      tenants: [{
        ...before.tenants[0],
        spendingLimitUsd: 5,
        spendingLimitPeriod: "MONTH",
        spentUsd: 1.5,
        spentThisMonthUsd: 0.5,
      }],
      next: null,
    };
    expect(TenantPageSchema.parse(tenants)).toEqual(tenants);
    expect(ReceivedTenantPageSchema.parse(withNewFields(tenants))).toEqual(tenants);
    expect(ReceivedTenantPageSchema.parse(before)).toEqual(before);
    const reception = { externalAgentId: "reception", name: "Reception", status: "SETUP" };
    const page = { agents: [reception], next: "next-page" };
    expect(AgentPageSchema.parse(page)).toEqual(page);
    expect(ReceivedAgentPageSchema.parse({ ...page, agents: [{ ...reception, status: "ENDING" }] }))
      .toEqual({ ...page, agents: [{ ...reception, status: "UNKNOWN" }] });
  });

  it("erases a person in one agent, or in every agent of the tenant by the id that they share", () =>
  {
    const everywhere = { externalTenantId: "bakery", externalPersonId: "ana" };
    expect(EraseTenantPersonSchema.parse(everywhere)).toEqual(everywhere);
    const personId = "0199a000-0000-7000-8000-000000000005";
    expect(accepts(EraseTenantPersonSchema, { externalTenantId: "bakery", personId })).toBe(false);
    expect(accepts(ErasePersonSchema, { externalTenantId: "bakery", person: { externalPersonId: "ana" } }))
      .toBe(false);
  });

  it("names a person by one id, once", () =>
  {
    const personId = inputs.requests.conversation.people[0]?.personId;
    const external = { externalPersonId: "dr-ana" };
    expect(accepts(RequestSchema, { ...fact, people: [external, { personId }] })).toBe(true);
    expect(accepts(RequestSchema, { ...fact, people: [{ ...external, personId }] })).toBe(false);
    expect(accepts(RequestSchema, { ...fact, people: [{ name: "Ana" }] })).toBe(false);
    expect(accepts(RequestSchema, { ...fact, people: [external, external] })).toBe(false);
  });

  it("refuses a group without the text of what can be said there", () =>
  {
    const group = { groupId: "group-on-duty", text: "Can someone take it?" };
    const using = (...groups: readonly unknown[]): unknown => ({ ...finding, groups });
    expect(accepts(RequestSchema, using(group))).toBe(true);
    expect(accepts(RequestSchema, using({ groupId: group.groupId }))).toBe(false);
    expect(accepts(RequestSchema, using({ ...group, text: " " }))).toBe(false);
    expect(accepts(RequestSchema, using(group, group))).toBe(false);
    expect(accepts(ChangeRequestSchema, { ...inputs.changeRequest, groups: [{ groupId: group.groupId }] }))
      .toBe(false);
  });

  it("connects nobody's own number unless the app turns that on, and reads an agent of a Runtime that does not say it", () =>
  {
    expect(CreateAgentSchema.parse(inputs.createAgent).personalAccountsEnabled).toBe(false);
    const change = {
      externalTenantId: "hospital-1",
      externalAgentId: "reception",
      personalAccountsEnabled: true,
    };
    expect(ChangeAgentSchema.parse(change)).toEqual(change);
    expect(accepts(ChangeAgentSchema, { ...change, personalAccountsEnabled: "yes" })).toBe(false);
    const { personalAccountsEnabled: _personalAccountsEnabled, ...before } = currentAgent;
    expect(ReceivedAgentSchema.parse(before)).not.toHaveProperty("personalAccountsEnabled");
    expect(accepts(AgentSchema, before)).toBe(false);
  });

  it("keeps nobody's documents unless the app turns that on, and reads an agent of a Runtime that does not say it", () =>
  {
    expect(CreateAgentSchema.parse(inputs.createAgent)).toMatchObject(keptDocuments);
    const change = { externalTenantId: "hospital-1", externalAgentId: "reception" };
    const turnedOn = { ...change, keptDocuments: true, keptDocumentsLimit: 10 };
    expect(ChangeAgentSchema.parse(turnedOn)).toEqual(turnedOn);
    for (const limit of [0, -1, 1.5, 10_001])
    {
      expect(accepts(ChangeAgentSchema, { ...change, keptDocumentsLimit: limit }), String(limit)).toBe(false);
    }
    const { keptDocuments: _keptDocuments, keptDocumentsLimit: _keptDocumentsLimit, ...before } =
      currentAgent;
    expect(ReceivedAgentSchema.parse(before)).not.toHaveProperty("keptDocuments");
  });

  it("uses nobody's own sites unless the app turns that on, and reads an agent of a Runtime that does not say it", () =>
  {
    expect(CreateAgentSchema.parse(inputs.createAgent).sitesByConversation).toBe(false);
    const change = {
      externalTenantId: "hospital-1",
      externalAgentId: "reception",
      sitesByConversation: true,
    };
    expect(ChangeAgentSchema.parse(change)).toEqual(change);
    expect(accepts(ChangeAgentSchema, { ...change, sitesByConversation: "yes" })).toBe(false);
    const { sitesByConversation: _sitesByConversation, ...before } = currentAgent;
    expect(ReceivedAgentSchema.parse(before)).not.toHaveProperty("sitesByConversation");
    expect(accepts(AgentSchema, before)).toBe(false);
  });

  it("lets only who asked decide in a group, and excludes no subject, unless the app says otherwise", () =>
  {
    const said = { groupWorkDecidedBy: "ANY_MEMBER", memoryExcludedSubjects: ["anything clinical"] };
    expect(CreateAgentSchema.parse(inputs.createAgent)).toMatchObject({
      groupWorkDecidedBy: "REQUESTER",
      memoryExcludedSubjects: [],
    });
    // An agent works and remembers unless its app turns that off.
    expect(CreateAgentSchema.parse(inputs.createAgent)).toMatchObject({
      workEnabled: true,
      memoryEnabled: true,
    });
    expect(CreateAgentSchema.parse({ ...inputs.createAgent, ...said })).toMatchObject(said);
    const change = { externalTenantId: "hospital-1", externalAgentId: "reception", ...said };
    expect(ChangeAgentSchema.parse(change)).toEqual(change);
    for (
      const wrong of [
        { groupWorkDecidedBy: "OWNER" },
        { memoryExcludedSubjects: [" "] },
        { memoryExcludedSubjects: Array.from({ length: 21 }, (_, index) => `subject ${String(index)}`) },
      ]
    )
    {
      expect(accepts(CreateAgentSchema, { ...inputs.createAgent, ...wrong })).toBe(false);
      expect(accepts(ChangeAgentSchema, { ...change, ...wrong })).toBe(false);
    }
    const agent = { ...currentAgent, ...said };
    expect(AgentSchema.parse(agent)).toEqual(agent);
    expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
    expect(ReceivedAgentSchema.parse({ ...agent, groupWorkDecidedBy: "ADDED_LATER" }).groupWorkDecidedBy)
      .toBe("UNKNOWN");
  });

  it("speaks for the business, unless the app says that it speaks for whoever asked", () =>
  {
    expect(CreateAgentSchema.parse(inputs.createAgent).speaksFor).toBe("BUSINESS");
    const change = { externalTenantId: "hospital-1", externalAgentId: "reception" };
    for (const speaksFor of ["BUSINESS", "REQUESTER"])
    {
      expect(CreateAgentSchema.parse({ ...inputs.createAgent, speaksFor }).speaksFor).toBe(speaksFor);
      expect(ChangeAgentSchema.parse({ ...change, speaksFor })).toEqual({ ...change, speaksFor });
      const agent = { ...currentAgent, speaksFor };
      expect(AgentSchema.parse(agent)).toEqual(agent);
      expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
    }
    expect(accepts(CreateAgentSchema, { ...inputs.createAgent, speaksFor: "TENANT" })).toBe(false);
    expect(accepts(ChangeAgentSchema, { ...change, speaksFor: "TENANT" })).toBe(false);
    // An app reads the agents of a Runtime that does not say it yet, and of one that says more.
    const { speaksFor: _unsaid, ...earlier } = currentAgent;
    expect(ReceivedAgentSchema.parse(earlier)).toEqual(earlier);
    expect(ReceivedAgentSchema.parse({ ...earlier, speaksFor: "ADDED_LATER" }).speaksFor).toBe("UNKNOWN");
  });

  it("talks to 3 people at a time for one work, unless the app gives another number", () =>
  {
    expect(CreateAgentSchema.parse(inputs.createAgent).maximumActiveContacts).toBe(3);
    const said = { maximumActiveContacts: 10 };
    expect(CreateAgentSchema.parse({ ...inputs.createAgent, ...said })).toMatchObject(said);
    const change = { externalTenantId: "hospital-1", externalAgentId: "reception", ...said };
    expect(ChangeAgentSchema.parse(change)).toEqual(change);
    for (const maximumActiveContacts of [0, -1, 1.5])
    {
      expect(accepts(CreateAgentSchema, { ...inputs.createAgent, maximumActiveContacts })).toBe(false);
      expect(accepts(ChangeAgentSchema, { ...change, maximumActiveContacts })).toBe(false);
    }
    const agent = { ...currentAgent, ...said };
    expect(AgentSchema.parse(agent)).toEqual(agent);
    expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
  });

  it("lets a person write as much as they want on the web, unless the app gives a limit", () =>
  {
    expect(CreateAgentSchema.parse(inputs.createAgent)).not.toHaveProperty("webDailyMessageLimit");
    const said = { webDailyMessageLimit: 200 };
    expect(CreateAgentSchema.parse({ ...inputs.createAgent, ...said })).toMatchObject(said);
    const change = { externalTenantId: "hospital-1", externalAgentId: "reception", ...said };
    expect(ChangeAgentSchema.parse(change)).toEqual(change);
    expect(accepts(ChangeAgentSchema, { ...change, webDailyMessageLimit: null })).toBe(true);
    // The database keeps it in 32 bits.
    for (const webDailyMessageLimit of [0, -1, 1.5, 2_147_483_648])
    {
      expect(accepts(CreateAgentSchema, { ...inputs.createAgent, webDailyMessageLimit })).toBe(false);
      expect(accepts(ChangeAgentSchema, { ...change, webDailyMessageLimit })).toBe(false);
    }
    for (const webDailyMessageLimit of [200, null])
    {
      const agent = { ...currentAgent, webDailyMessageLimit };
      expect(AgentSchema.parse(agent)).toEqual(agent);
      expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
    }
  });

  it("lets nobody see all of the agent's data, unless the app names up to 50 people, each once", () =>
  {
    const numbered = (count: number): readonly unknown[] =>
      Array.from({ length: count }, (_, index) => ({ externalPersonId: `person-${String(index)}` }));
    const accountant = { externalPersonId: "accountant" };
    expect(CreateAgentSchema.parse(inputs.createAgent).agentDataPeople).toEqual([]);
    for (
      const agentDataPeople of [
        [],
        [accountant, { personId: "0199a000-0000-7000-8000-000000000001" }],
        numbered(50),
      ]
    )
    {
      const change = { externalTenantId: "hospital-1", externalAgentId: "reception", agentDataPeople };
      const agent = { ...currentAgent, agentDataPeople };
      expect(CreateAgentSchema.parse({ ...inputs.createAgent, agentDataPeople }).agentDataPeople)
        .toEqual(agentDataPeople);
      expect(ChangeAgentSchema.parse(change)).toEqual(change);
      expect(AgentSchema.parse(agent)).toEqual(agent);
      expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
    }
    for (const agentDataPeople of [numbered(51), [accountant, accountant], [{ name: "Ana" }]])
    {
      expect(accepts(CreateAgentSchema, { ...inputs.createAgent, agentDataPeople })).toBe(false);
      expect(
        accepts(ChangeAgentSchema, {
          externalTenantId: "hospital-1",
          externalAgentId: "reception",
          agentDataPeople,
        }),
      ).toBe(
        false,
      );
    }
  });

  it("takes part in groups and answers strangers only when told to, and asks for OKs unless told not to", () =>
  {
    const defaults = {
      groupsEnabled: false,
      groupSpeaksBySelf: ["WORK_IN_PROGRESS"],
      approvalEnabled: true,
    };
    const onlyCalled = {
      groupsEnabled: true,
      groupSpeaksBySelf: [],
      approvalEnabled: false,
      answersStrangers: true,
    };
    const everyReason = { ...onlyCalled, groupSpeaksBySelf: ["WORK_IN_PROGRESS", "CAN_HELP"] };
    const unsaid = CreateAgentSchema.parse(inputs.createAgent);
    expect(unsaid).toMatchObject(defaults);
    // Nobody said whom it answers, which the Runtime takes as only whom the app named.
    expect(unsaid).not.toHaveProperty("answersStrangers");
    for (const said of [onlyCalled, everyReason])
    {
      const change = { externalTenantId: "hospital-1", externalAgentId: "reception", ...said };
      const agent = { ...currentAgent, ...said };
      expect(CreateAgentSchema.parse({ ...inputs.createAgent, ...said })).toMatchObject(said);
      expect(ChangeAgentSchema.parse(change)).toEqual(change);
      expect(AgentSchema.parse(agent)).toEqual(agent);
      expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
    }
    for (const groupSpeaksBySelf of [["CAN_HELP", "CAN_HELP"], ["CALLED"]])
    {
      expect(accepts(CreateAgentSchema, { ...inputs.createAgent, groupSpeaksBySelf })).toBe(false);
      expect(
        accepts(ChangeAgentSchema, {
          externalTenantId: "hospital-1",
          externalAgentId: "reception",
          groupSpeaksBySelf,
        }),
      )
        .toBe(false);
    }
    const later = { ...currentAgent, groupSpeaksBySelf: ["ADDED_LATER"] };
    expect(ReceivedAgentSchema.parse(later).groupSpeaksBySelf).toEqual(["UNKNOWN"]);
  });

  it("gives the app 30 minutes to answer, unless the agent or the request says otherwise", () =>
  {
    const { appAnswerMinutes, ...settings } = inputs.createAgent;
    expect(CreateAgentSchema.parse(inputs.createAgent).appAnswerMinutes)
      .toBe(appAnswerMinutes);
    expect(CreateAgentSchema.parse(settings).appAnswerMinutes).toBe(30);
    expect(RequestSchema.parse(finding)).toHaveProperty("appAnswerMinutes", 10);
    expect(RequestSchema.parse(fact)).not.toHaveProperty("appAnswerMinutes");
  });

  it.each([
    [undefined, false],
    ["LOW", false],
    ["NORMAL", false],
    ["HIGH", true],
    ["EMERGENCY", true],
  ])("with urgency %s, is valid outside the hours: %s", (urgency, accepted) =>
  {
    expect(accepts(RequestSchema, { ...fact, urgency, validOutsideHours: true })).toBe(accepted);
    expect(accepts(RequestSchema, { ...fact, urgency, validOutsideHours: false })).toBe(true);
  });

  it("does not change a request to be valid outside the hours without urgency", () =>
  {
    const change = { ...inputs.changeRequest, validOutsideHours: true };
    expect(accepts(ChangeRequestSchema, { ...change, urgency: "HIGH" })).toBe(true);
    expect(accepts(ChangeRequestSchema, { ...change, urgency: "NORMAL" })).toBe(false);
    // Without an urgency here, the one of the request decides, and only the Runtime knows it.
    expect(accepts(ChangeRequestSchema, { ...change, urgency: undefined })).toBe(true);
  });

  it("needs the offset of an instant", () =>
  {
    expect(accepts(RequestSchema, { ...fact, deadline: "2026-12-24T15:00:00Z" })).toBe(true);
    expect(accepts(RequestSchema, { ...fact, deadline: "2026-12-24T15:00:00" })).toBe(false);
  });

  it("takes no spending limit, by month, neither of an agent nor of a request", () =>
  {
    const limit = { monthlySpendingLimitUsd: "50.00" };
    const { externalTenantId, externalAgentId } = agents.change;
    expect(accepts(CreateAgentSchema, { ...inputs.createAgent, ...limit })).toBe(false);
    expect(accepts(ChangeAgentSchema, { externalTenantId, externalAgentId, ...limit })).toBe(false);
    expect(accepts(RequestSchema, { ...fact, ...limit })).toBe(false);
  });

  it("leaves the settings of every capability to its manifest", () =>
  {
    const withSettings = (capabilitySettings: unknown): unknown => ({ ...fact, capabilitySettings });
    const daily = { "follow-up": { unrequestedDailyLimit: 1 } };
    expect(RequestSchema.parse(withSettings(daily))).toMatchObject({ capabilitySettings: daily });
    expect(accepts(RequestSchema, withSettings({ "of-the-app": { any: ["thing"] } }))).toBe(true);
    expect(accepts(RequestSchema, withSettings({ negotiation: "up to 300" }))).toBe(false);
    const capabilities = { "follow-up": { enabled: true, settings: daily["follow-up"] } };
    expect(CreateAgentSchema.parse({ ...inputs.createAgent, capabilities })).toMatchObject({
      capabilities,
    });
    expect(accepts(CreateAgentSchema, {
      ...inputs.createAgent,
      capabilities: { "follow-up": { settings: daily["follow-up"] } },
    })).toBe(false);
  });

  it.each([
    ["goal", 4_000, (size: number) => ({ ...finding, goal: "x".repeat(size) })],
    ["fact", 4_000, (size: number) => ({ ...fact, fact: "x".repeat(size) })],
    ["context", 20_000, (size: number) => ({ ...fact, context: "x".repeat(size) })],
    ["people", 100, (size: number) => ({
      ...fact,
      people: Array.from({ length: size }, (_, index) => ({ externalPersonId: String(index) })),
    })],
    ["addresses", 10, (size: number) => ({
      ...fact,
      people: [{
        externalPersonId: "ana",
        addresses: Array.from({ length: size }, () => ({ channel: "WHATSAPP", address: "+550000000001" })),
      }],
    })],
    ["actions", 50, (size: number) => ({
      ...fact,
      actions: Array.from({ length: size }, (_, index) => ({ name: String(index), description: "x" })),
    })],
    ["groups", 20, (size: number) => ({
      ...fact,
      groups: Array.from({ length: size }, (_, index) => ({ groupId: String(index), text: "x" })),
    })],
    ["files", 20, (size: number) => ({
      ...fact,
      files: Array.from({ length: size }, () => ({ fileId: inputs.getWork.workId })),
    })],
    ["capabilities with settings", 100, (size: number) => ({
      ...fact,
      capabilitySettings: Object.fromEntries(
        Array.from({ length: size }, (_, index) => [`c${String(index)}`, {}]),
      ),
    })],
    ["depth of the result schema", 20, (size: number) => ({ ...fact, resultSchema: schemaOfDepth(size) })],
    [
      "bytes of the result schema",
      16_384,
      (size: number) => ({ ...fact, resultSchema: schemaOfBytes(size) }),
    ],
  ])("limits %s to %i", (_name, limit, request) =>
  {
    expect(RequestSchema.safeParse(request(limit)).error).toBeUndefined();
    expect(accepts(RequestSchema, request(limit + 1))).toBe(false);
  });

  it("refuses, without failing, a value nested deeply enough to exhaust the stack", () =>
  {
    expect(accepts(RequestSchema, { ...fact, resultSchema: schemaOfDepth(200_000) })).toBe(false);
    expect(accepts(RequestSchema, { ...fact, capabilitySettings: { other: schemaOfDepth(200_000) } })).toBe(
      false,
    );
  });

  it("refuses a result schema that refers to something outside itself", () =>
  {
    const withResult = (resultSchema: unknown): unknown => ({ ...fact, resultSchema });
    const property = (schema: unknown): unknown =>
      withResult({ type: "object", properties: { price: schema } });
    expect(accepts(RequestSchema, property({ $ref: "#/$defs/price" }))).toBe(true);
    expect(accepts(RequestSchema, withResult({ type: "object", properties: { $ref: { type: "string" } } })))
      .toBe(true);
    expect(accepts(RequestSchema, property({ $ref: "https://example.test/price.json" }))).toBe(false);
    expect(accepts(RequestSchema, property({ anyOf: [{ $dynamicRef: "other.json#price" }] }))).toBe(false);
    expect(accepts(RequestSchema, withResult({ type: "object", $schema: "https://example.test/schema" })))
      .toBe(false);
    expect(accepts(RequestSchema, withResult({ type: "array" }))).toBe(false);
  });

  it("refuses a result schema that matches text against a pattern", () =>
  {
    const withResult = (keywords: object): unknown => ({
      ...fact,
      resultSchema: { type: "object", ...keywords },
    });
    const pattern = "^(a+)+$";
    for (
      const keywords of [
        { properties: { price: { type: "string", pattern } } },
        { properties: { price: { anyOf: [{ type: "null" }, { pattern }] } } },
        { patternProperties: { [pattern]: { type: "string" } } },
        { propertyNames: { maxLength: 10 } },
        { properties: { price: { type: "string", format: "regex" } } },
        { $defs: { price: { pattern } }, properties: { price: { $ref: "#/$defs/price" } } },
      ]
    )
    {
      expect(RequestSchema.safeParse(withResult(keywords)).error?.issues).toMatchObject([{
        path: ["resultSchema"],
        message: "The schema cannot use pattern, patternProperties, propertyNames or the regex format.",
      }]);
    }
    for (
      const keywords of [
        { properties: { price: { type: "string", format: "date-time" } } },
        { properties: { pattern: { type: "string" }, format: { type: "string" } } },
      ]
    )
    {
      expect(accepts(RequestSchema, withResult(keywords))).toBe(true);
    }
  });

  it("says who gives an OK, one person at a time, in the request or while the OK waits", () =>
  {
    const approver = { externalPersonId: "gym-owner" };
    const { approvalId } = approvalRequested.payload.approval;
    const { externalTenantId, externalAgentId, externalRequestId } = fact;
    const change = { externalTenantId, externalAgentId, externalRequestId };
    expect(RequestSchema.parse({ ...fact, approver })).toMatchObject({ approver });
    expect(ChangeRequestSchema.parse({ ...change, approver })).toEqual({ ...change, approver });
    expect(ChangeRequestSchema.parse({ ...change, approver: null })).toEqual({ ...change, approver: null });
    expect(accepts(RequestSchema, { ...fact, approver: [approver] })).toBe(false);
    const named = {
      externalTenantId,
      externalAgentId,
      workId: approvalRequested.workId,
      approvalId,
      approver,
    };
    expect(NameApproverSchema.parse(named)).toEqual(named);
    expect(accepts(NameApproverSchema, { ...named, approver: undefined })).toBe(false);
    expect(accepts(NameApproverSchema, { ...named, approver: null })).toBe(false);
    expect(() => z.toJSONSchema(NameApproverSchema, { io: "input" })).not.toThrow();
  });

  it("gives MCP a JSON Schema of every input", () =>
  {
    for (const [, schema] of acceptedInputs)
    {
      expect(() => z.toJSONSchema(schema, { io: "input" })).not.toThrow();
    }
  });
});

describe("What the Runtime sends", () =>
{
  it("has a fixture of every event", () =>
  {
    const names = [
      ...events,
      approvalRequested,
      participantChanged,
      talkedWith,
      contactChecked,
      doNotContact,
      addressProven,
      withTeam,
      back,
      memberJoined,
      numberStopped,
      groupQuiet,
      appTried,
    ].map((
      event,
    ) => event.event);
    expect(new Set(names)).toEqual(new Set(OutboxEventNameSchema.options));
  });

  it.each(events.map((event) => [event.event, event] as const))(
    "reads the 0.4.0 %s on both sides",
    (_name, event) =>
    {
      expect(OutboxEventSchema.parse(event)).toEqual(event);
      expect(ReceivedOutboxEventSchema.parse(event)).toEqual(event);
    },
  );

  it.each(events.map((event) => [event.event, event] as const))("ignores new fields of %s", (_name, event) =>
  {
    const newer = withNewFields(event);
    expect(accepts(OutboxEventSchema, newer)).toBe(false);
    const data = event.payload.outcome?.data ?? event.payload.work?.outcome?.data;
    // The data is the app's own shape, so nothing is taken from it.
    if (data == null) expect(ReceivedOutboxEventSchema.parse(newer)).toEqual(event);
    else expect(ReceivedOutboxEventSchema.parse(newer)).toMatchObject(event);
  });

  it("keeps an event it does not know, with its name and payload", () =>
  {
    const newer = { ...eventNamed("DEADLINE_PASSED"), event: "ADDED_LATER", payload: { anything: [1] } };
    expect(ReceivedOutboxEventSchema.parse(newer)).toEqual({
      ...newer,
      event: "UNKNOWN",
      unknownEvent: "ADDED_LATER",
    });
    const page = { events: [...events, newer], next: null };
    expect(ReceivedOutboxEventPageSchema.parse(page).events).toHaveLength(events.length + 1);
    expect(accepts(OutboxEventPageSchema, page)).toBe(false);
    expectTypeOf<UnknownEvent["unknownEvent"]>().toEqualTypeOf<string>();
  });

  it("does not take a known event with a broken payload for an unknown one", () =>
  {
    expect(accepts(ReceivedOutboxEventSchema, { ...eventNamed("DEADLINE_PASSED"), payload: {} })).toBe(false);
  });

  it("reads a value it does not know as UNKNOWN", () =>
  {
    const text = JSON.stringify(events)
      .replaceAll(
        /"(?:WHATSAPP|OBJECTIVE|EXTERNAL|WAITING|RELEASED|REPLIED|APPROVED|RESOLVED|FAILED|OPEN|CLOSED|INBOUND|TEXT|IMAGE|AUDIO|FILE|PARTICIPANT_CONFIRMATION|PARTICIPANTS_UNRESPONSIVE)"/gu,
        "\"ADDED_LATER\"",
      );
    const read = ReceivedOutboxEventPageSchema.parse(JSON.parse(`{"events":${text},"next":null}`));
    const again = JSON.stringify(read);
    expect(again).not.toContain("ADDED_LATER");
    expect(again.match(/"UNKNOWN"/gu)).toHaveLength(text.match(/"ADDED_LATER"/gu)?.length ?? 0);
  });

  it("tells of an OK taken back, which an app on the previous version reads as UNKNOWN", () =>
  {
    const approved = {
      action: "book_visit",
      description: "Book the visit for Monday at 10:00",
      status: "APPROVED",
      requestedAt: "2026-12-24T12:00:00Z",
      decidedAt: "2026-12-24T12:05:00Z",
      decidedBy: null,
    };
    const withdrawn = { ...approved, status: "WITHDRAWN", decidedAt: "2026-12-24T12:10:00Z" };
    for (const approval of [approved, withdrawn])
    {
      expect(ApprovalSchema.parse(approval)).toEqual(approval);
      expect(ReceivedApprovalSchema.parse(approval)).toEqual(approval);
    }
    expect(PreviousApprovalSchema.parse(approved)).toEqual(approved);
    expect(PreviousApprovalSchema.parse(withdrawn)).toEqual({ ...withdrawn, status: "UNKNOWN" });
  });

  it("leaves an event of no work without work, request and order, all together", () =>
  {
    const { workId, sequence } = eventNamed("DEADLINE_PASSED");
    for (const field of [{ workId }, { sequence }, { externalRequestId: "finding-881" }])
    {
      expect(accepts(OutboxEventSchema, { ...eventNamed("PERSON_ERASED"), ...field })).toBe(false);
    }
    expect(accepts(OutboxEventSchema, { ...eventNamed("DEADLINE_PASSED"), workId: null })).toBe(false);
    expect(accepts(OutboxEventSchema, { ...eventNamed("DEADLINE_PASSED"), sequence: null })).toBe(false);
  });

  it.each([
    ["TALKED_WITH", talkedWith],
    ["CONTACT_CHECKED", contactChecked],
    ["DO_NOT_CONTACT", doNotContact],
    ["ADDRESS_PROVEN", addressProven],
    ["CONVERSATION_WITH_TEAM", withTeam],
    ["CONVERSATION_BACK", back],
    ["GROUP_MEMBER_JOINED", memberJoined],
    ["NUMBER_STOPPED", numberStopped],
    ["GROUP_QUIET", groupQuiet],
    ["APP_TRIED", appTried],
  ])(
    "tells of %s, on both sides and apart from any work",
    (_name, event) =>
    {
      expect(OutboxEventSchema.parse(event)).toEqual(event);
      expect(ReceivedOutboxEventSchema.parse(event)).toEqual(event);
      const newer = withNewFields(event);
      expect(accepts(OutboxEventSchema, newer)).toBe(false);
      expect(ReceivedOutboxEventSchema.parse(newer)).toEqual(event);
      const { workId, sequence } = eventNamed("DEADLINE_PASSED");
      for (const field of [{ workId }, { sequence }, { externalRequestId: "finding-881" }])
      {
        expect(accepts(OutboxEventSchema, { ...event, ...field })).toBe(false);
      }
    },
  );

  it("tells of an address that is nobody's yet", () =>
  {
    const free = {
      ...addressProven,
      payload: { ...addressProven.payload, currentPerson: null, openWorkIds: [] },
    };
    expect(OutboxEventSchema.parse(free)).toEqual(free);
    expect(ReceivedOutboxEventSchema.parse(free)).toEqual(free);
  });

  it("tells of who entered a group without an id of the app, and never in a group that nobody enters", () =>
  {
    const withPayload = (fields: object): unknown => ({
      ...memberJoined,
      payload: { ...memberJoined.payload, ...fields },
    });
    const unnamed = withPayload({ person: { personId: memberJoined.payload.person.personId } });
    expect(OutboxEventSchema.parse(unnamed)).toEqual(unnamed);
    expect(ReceivedOutboxEventSchema.parse(unnamed)).toEqual(unnamed);
    expect(accepts(OutboxEventSchema, withPayload({ participation: "BLOCKED" }))).toBe(false);
    expect(ReceivedOutboxEventSchema.parse(withPayload({ participation: "ADDED_LATER" }))).toMatchObject({
      payload: { participation: "UNKNOWN" },
    });
  });

  it("tells of a group that the team answers by hand, with no summary, and reads a newer cause as UNKNOWN", () =>
  {
    const { summary: _summary, ...payload } = withTeam.payload;
    const typed = {
      ...withTeam,
      payload: {
        ...payload,
        withWhom: { groupId: "account-1:120363000000000001@g.us" },
        cause: "TEAM_TYPED",
      },
    };
    expect(OutboxEventSchema.parse(typed)).toEqual(typed);
    expect(ReceivedOutboxEventSchema.parse(typed)).toEqual(typed);
    for (const event of [withTeam, back])
    {
      const newer = { ...event, payload: { ...event.payload, cause: "SCHEDULE" } };
      expect(accepts(OutboxEventSchema, newer)).toBe(false);
      expect(ReceivedOutboxEventSchema.parse(newer)).toMatchObject({ payload: { cause: "UNKNOWN" } });
    }
  });

  it("tells that an OK waits, for one person or for the app to say who", () =>
  {
    const { approval } = approvalRequested.payload;
    const withApproval = (value: object): unknown => ({
      ...approvalRequested,
      payload: { ...approvalRequested.payload, approval: value },
    });
    for (const waitingFor of [approval.waitingFor, null])
    {
      const event = withApproval({ ...approval, waitingFor });
      expect(OutboxEventSchema.parse(event)).toEqual(event);
      expect(ReceivedOutboxEventSchema.parse(event)).toEqual(event);
    }
    expect(accepts(OutboxEventSchema, { ...approvalRequested, payload: { approval } })).toBe(false);
    const newer = withNewFields(approvalRequested);
    expect(accepts(OutboxEventSchema, newer)).toBe(false);
    expect(ReceivedOutboxEventSchema.parse(newer)).toEqual(approvalRequested);
    const { approvalId, waitingFor, ...before } = approval;
    // An approval inside a work may come without both, and this event never does.
    expect(accepts(ApprovalSchema, before)).toBe(true);
    for (const missing of [{ ...before, approvalId }, { ...before, waitingFor }])
    {
      expect(accepts(OutboxEventSchema, withApproval(missing))).toBe(false);
      expect(accepts(ReceivedOutboxEventSchema, withApproval(missing))).toBe(false);
    }
  });

  it("tells of a participant who changed, and for whom the work is", () =>
  {
    for (const forWhom of [participantChanged.payload.forWhom, { groupId: "group-on-duty" }, null])
    {
      const event = { ...participantChanged, payload: { ...participantChanged.payload, forWhom } };
      expect(OutboxEventSchema.parse(event)).toEqual(event);
      expect(ReceivedOutboxEventSchema.parse(event)).toEqual(event);
      const newer = withNewFields(event);
      expect(accepts(OutboxEventSchema, newer)).toBe(false);
      expect(ReceivedOutboxEventSchema.parse(newer)).toEqual(event);
    }
    const { participant } = participantChanged.payload;
    expect(accepts(OutboxEventSchema, { ...participantChanged, payload: { participant } })).toBe(false);
    expect(accepts(OutboxEventSchema, { ...participantChanged, workId: null })).toBe(false);
  });

  it("tells who was chosen in a closed work", () =>
  {
    const before = eventNamed("WORK_CLOSED");
    const { work } = before.payload;
    const participants = work?.participants.map((participant, index) => ({
      ...participant,
      chosen: index === 1,
    }));
    const event = {
      ...before,
      payload: { ...before.payload, work: { ...work, participants } },
    };
    expect(OutboxEventSchema.parse(event)).toEqual(event);
    expect(ReceivedOutboxEventSchema.parse(event)).toEqual(event);
    expect(participants).toHaveLength(2);
  });

  it.each(["WORK_STARTED", "WORK_CLOSED", "WORK_REOPENED"])(
    "always tells in %s for whom the work is",
    (name) =>
    {
      const event = eventNamed(name);
      const telling = (forWhom: unknown): unknown => ({ ...event, payload: { ...event.payload, forWhom } });
      const owners = [
        { person: { externalPersonId: "dr-rui" } },
        { person: { personId: "0199a000-0000-7000-8000-000000000002" } },
        { groupId: "group-on-duty" },
        null,
      ];
      for (const forWhom of owners)
      {
        expect(OutboxEventSchema.parse(telling(forWhom))).toEqual(telling(forWhom));
        expect(ReceivedOutboxEventSchema.parse(telling(forWhom))).toMatchObject({ payload: { forWhom } });
      }
      for (const forWhom of [undefined, {}])
      {
        expect(accepts(OutboxEventSchema, telling(forWhom))).toBe(false);
        expect(accepts(ReceivedOutboxEventSchema, telling(forWhom))).toBe(false);
      }
    },
  );

  it("tells of a late reply whom the work was for and where its updates go, when the Runtime says so", () =>
  {
    const event = eventNamed("MESSAGE_AFTER_CLOSE");
    const telling = (fields: object): unknown => ({ ...event, payload: { ...event.payload, ...fields } });
    const personId = "0199a000-0000-7000-8000-000000000002";
    const requester = { personId, externalPersonId: null, name: "Rui" };
    for (const updatesGoTo of [{ groupId: "group-on-duty" }, { personId }, null])
    {
      const told = telling({ requester, updatesGoTo });
      expect(OutboxEventSchema.parse(told)).toEqual(told);
      expect(ReceivedOutboxEventSchema.parse(told)).toEqual(told);
    }
    const forNobody = telling({ requester: null, updatesGoTo: null });
    expect(OutboxEventSchema.parse(forNobody)).toEqual(forNobody);
    expect(accepts(OutboxEventSchema, telling({ updatesGoTo: {} }))).toBe(false);
    expect(accepts(OutboxEventSchema, telling({ updatesGoTo: { personId, groupId: "group-on-duty" } }))).toBe(
      false,
    );
  });

  it("tells what a person answered to a notice and when one held for the next day goes out", () =>
  {
    const { participant, forWhom } = participantChanged.payload;
    const telling = (fields: object): unknown => ({
      ...participantChanged,
      payload: { forWhom, participant: { ...participant, ...fields } },
    });
    const held = { status: "WAITING", contactedAt: null, firstReplyAt: null, chosen: false };
    for (
      const fields of [
        { answer: "CONFIRMED", nextAttemptAt: null },
        { answer: "CANNOT", nextAttemptAt: null },
        { answer: null, nextAttemptAt: null },
        { ...held, answer: null, nextAttemptAt: "2026-12-25T00:00:00Z" },
      ]
    )
    {
      expect(OutboxEventSchema.parse(telling(fields))).toEqual(telling(fields));
      expect(ReceivedOutboxEventSchema.parse(telling(fields))).toEqual(telling(fields));
    }
    for (const wrong of [{ answer: "ASKED" }, { nextAttemptAt: "tomorrow" }])
    {
      expect(accepts(OutboxEventSchema, telling(wrong))).toBe(false);
    }
    expect(ReceivedOutboxEventSchema.parse(telling({ answer: "ADDED_LATER" })))
      .toEqual(telling({ answer: "UNKNOWN" }));
  });

  it("reads the participants of the previous version, on both sides, without an answer or a next attempt", () =>
  {
    for (const schema of [OutboxEventSchema, ReceivedOutboxEventSchema])
    {
      expect(schema.parse(participantChanged)).toEqual(participantChanged);
    }
  });

  it("tells who talked with a person or in a group, and never without either", () =>
  {
    const withPayload = (fields: object): unknown => ({
      ...talkedWith,
      payload: { ...talkedWith.payload, ...fields },
    });
    expect(accepts(OutboxEventSchema, withPayload({ groupId: "group-on-duty" }))).toBe(true);
    expect(accepts(OutboxEventSchema, withPayload({ forPerson: null, groupId: "group-on-duty" }))).toBe(true);
    expect(accepts(OutboxEventSchema, withPayload({ forPerson: null }))).toBe(false);
    expect(accepts(OutboxEventSchema, withPayload({ text: "Hi" }))).toBe(false);
  });

  it("tells of a checked address only with its answer", () =>
  {
    const withPayload = (fields: object): unknown => ({
      ...contactChecked,
      payload: { ...contactChecked.payload, ...fields },
    });
    expect(accepts(OutboxEventSchema, withPayload({ result: "UNREGISTERED" }))).toBe(true);
    expect(accepts(OutboxEventSchema, withPayload({ result: "INDETERMINATE" }))).toBe(false);
    expect(accepts(OutboxEventSchema, withPayload({ address: "0000-0002" }))).toBe(false);
    expect(ReceivedOutboxEventSchema.parse(withPayload({ result: "ADDED_LATER" }))).toMatchObject({
      event: "CONTACT_CHECKED",
      payload: { result: "UNKNOWN" },
    });
  });

  it("sends the notices an app asks for, and none by default", () =>
  {
    expect(AppNoticesSchema.parse(undefined)).toEqual([]);
    const all = ["CONTACT_CHECKED", "GROUP_MEMBER_JOINED", "NUMBER_STOPPED", "TALKED_WITH"];
    expect(AppNoticesSchema.parse(all)).toEqual(all);
    expect(accepts(AppNoticesSchema, ["TALKED_WITH", "TALKED_WITH"])).toBe(false);
    expect(accepts(AppNoticesSchema, ["WORK_CLOSED"])).toBe(false);
  });

  it("tells what a work came from, as the app named it, only when there is something", () =>
  {
    const started = eventNamed("WORK_STARTED");
    expect(started.payload).not.toHaveProperty("originReference");
    const payload = { ...started.payload, originReference: "list-entry:42" };
    expect(OutboxEventSchema.parse({ ...started, payload })).toEqual({ ...started, payload });
    expect(ReceivedOutboxEventSchema.parse({ ...started, payload })).toMatchObject({
      payload: { originReference: "list-entry:42" },
    });
    for (const originReference of ["", "a".repeat(201)])
    {
      expect(accepts(OutboxEventSchema, { ...started, payload: { ...payload, originReference } })).toBe(
        false,
      );
    }
  });

  it("tells who was erased and nothing else about the person", () =>
  {
    const erased = eventNamed("PERSON_ERASED");
    expect(Object.keys(erased.payload).sort()).toEqual(["erasedAt", "externalPersonId", "personId"]);
    expect(accepts(OutboxEventSchema, { ...erased, payload: { ...erased.payload, name: "Dr. Ana" } })).toBe(
      false,
    );
  });

  it("lists the groups of the agent's number, and the app ignores new fields", () =>
  {
    const page = { groups: [{ groupId: "group-on-duty", name: "On duty" }], next: null };
    expect(GroupPageSchema.parse(page)).toEqual(page);
    expect(ReceivedGroupPageSchema.parse(withNewFields(page))).toEqual(page);
  });

  it.each([["with every setting", currentAgent], ["in its setup", agentInSetup]])(
    "answers an agent %s, and the app ignores new fields",
    (_name, agent) =>
    {
      expect(AgentSchema.parse(agent)).toEqual(agent);
      expect(ReceivedAgentSchema.parse(agent)).toEqual(agent);
      const { spendingLimitPeriod: _period, spentThisMonthUsd: _month, ...of060 } = agent;
      expect(ReceivedAgentSchema.parse(of060)).toEqual(of060);
      const { capabilities, ...others } = agent;
      // A new name among the capabilities is one more capability, not a new field.
      const newer = { ...AnyObjectSchema.parse(withNewFields(others)), capabilities };
      expect(accepts(AgentSchema, newer)).toBe(false);
      expect(ReceivedAgentSchema.parse(newer)).toEqual(agent);
    },
  );

  it("reads what a newer Runtime added to an agent", () =>
  {
    const added = { enabled: true, settings: { addedLater: [1] }, addedLater: true };
    const newer = { ...currentAgent, status: "ADDED_LATER", capabilities: { "follow-up": added } };
    expect(ReceivedAgentSchema.parse(newer)).toEqual({
      ...currentAgent,
      status: "UNKNOWN",
      capabilities: { "follow-up": { enabled: true, settings: { addedLater: [1] } } },
    });
  });

  it("leaves nothing out of an agent", () =>
  {
    const { retentionDays: _retentionDays, ...incomplete } = currentAgent;
    expect(accepts(AgentSchema, incomplete)).toBe(false);
  });

  it("sends instants in UTC", () =>
  {
    const event = eventNamed("DEADLINE_PASSED");
    expect(accepts(OutboxEventSchema, { ...event, createdAt: "2026-12-24T14:31:05-03:00" })).toBe(false);
  });

  it.each([
    ["resolved without evidence", { evidence: null }],
    ["failed without a reason", { result: "FAILED" }],
    ["cancelled with a reason", { result: "CANCELLED", failureReason: "NO_PARTICIPANT" }],
  ])("refuses an outcome %s", (_name, change) =>
  {
    const event = eventNamed("WORK_CLOSED");
    const { work } = event.payload;
    const changed = { ...work, outcome: { ...work?.outcome, ...change } };
    expect(accepts(OutboxEventSchema, { ...event, payload: { work: changed } })).toBe(false);
  });

  it.each([
    ["closed without an outcome", { outcome: null }],
    ["open with an outcome", { status: "OPEN" }],
    ["closed and waiting", { waitingFor: "EXTERNAL" }],
  ])("refuses work %s", (_name, change) =>
  {
    const event = eventNamed("WORK_CLOSED");
    const changed = { ...event.payload.work, ...change };
    expect(accepts(OutboxEventSchema, { ...event, payload: { work: changed } })).toBe(false);
  });

  it("answers a connected app and its key, and the app ignores new fields", () =>
  {
    const app = {
      appId: "01900000-0000-7000-8000-000000000001",
      name: "Shop",
      grants: [{ externalAgentId: "reception", receivesUnrequested: false, changesAgent: true }],
      webhookUrl: "https://acme.example/notices",
      webhookSecret: { ending: "x9Q=", previousEndsAt: null },
      failingNotices: { count: 2, since: "2026-12-24T17:31:05Z", status: 503 },
      createdAt: "2026-12-20T10:00:00Z",
      lastCallAt: "2026-12-24T17:30:00Z",
      lastDeliveredAt: null,
      keys: [{
        keyId: "01900000-0000-7000-8000-000000000002",
        name: "Server",
        ending: "a1B2",
        createdAt: "2026-12-20T10:00:00Z",
        lastUsedAt: null,
        endsAt: null,
      }],
    };
    const created = { key: "jarvix_client_secret", clientId: "client", clientSecret: "secret", app };
    expect(CreatedKeySchema.parse(created)).toEqual(created);
    expect(accepts(CreatedKeySchema, withNewFields(created))).toBe(false);
    expect(ReceivedCreatedKeySchema.parse(withNewFields(created))).toEqual(created);
  });

  it("takes a site or a file of the web, or a note, and lists the sources", () =>
  {
    const site = { kind: "SITE", address: "https://acme.example/", language: "PORTUGUESE" };
    const call = { ...site, externalTenantId: "acme" };
    expect(AddKnowledgeSourceSchema.parse(call)).toEqual({ ...call, externalAgentIds: null });
    const sourceId = "0198f1a0-0000-7000-8000-000000000001";
    for (const [externalAgentIds, accepted] of usedBy)
    {
      const change = { externalTenantId: "acme", sourceId, externalAgentIds };
      expect(accepts(AddKnowledgeSourceSchema, { ...call, externalAgentIds })).toBe(accepted);
      expect(accepts(ChangeKnowledgeSourceSchema, change)).toBe(accepted);
    }
    for (
      const wrong of [
        { kind: "NOTE" },
        { text: "Aberto aos sábados." },
        { address: "ftp://acme.example/" },
        { address: "http://127.0.0.1/" },
        { address: "acme.example" },
        { language: "pt-BR" },
        { checkedAt: null },
      ]
    )
    {
      expect(accepts(AddKnowledgeSourceSchema, { ...call, ...wrong })).toBe(false);
    }
    const note = {
      externalTenantId: "acme",
      kind: "NOTE",
      text: "Aberto aos sábados.",
      language: "PORTUGUESE",
    };
    expect(AddKnowledgeSourceSchema.parse(note)).toEqual({ ...note, externalAgentIds: null });
    for (const text of [" ", "t".repeat(8_001)])
    {
      expect(accepts(AddKnowledgeSourceSchema, { ...note, text })).toBe(false);
    }
    const source = {
      ...site,
      sourceId,
      externalAgentIds: ["reception"],
      lastCheckedAt: null,
      lastError: null,
    };
    const list = { sources: [source] };
    expect(KnowledgeSourceListSchema.parse(list)).toEqual(list);
    const replacing = { sources: [{ ...source, waits: true, hasText: true }] };
    expect(KnowledgeSourceListSchema.parse(replacing)).toEqual(replacing);
    expect(ReceivedKnowledgeSourceListSchema.parse(replacing)).toEqual(replacing);
    const studied = { sources: [{ ...source, scanned: true, study: "NOT_STUDIED" }] };
    expect(KnowledgeSourceListSchema.parse(studied)).toEqual(studied);
    expect(ReceivedKnowledgeSourceListSchema.parse({ sources: [{ ...source, study: "ADDED_LATER" }] }))
      .toEqual({
        sources: [{ ...source, study: "UNKNOWN" }],
      });
    expect(accepts(KnowledgeSourceListSchema, { sources: [withNewFields(source)] })).toBe(false);
    const newer = withNewFields({ sources: [withNewFields({ ...source, kind: "ADDED_LATER" })] });
    expect(ReceivedKnowledgeSourceListSchema.parse(newer)).toEqual({
      sources: [{ ...source, kind: "UNKNOWN" }],
    });
  });

  it("answers a study with what it says and proposes, and the app ignores new fields", () =>
  {
    const id = "0198f1a0-0000-7000-8000-000000000001";
    const statement = {
      id,
      kind: "DOES",
      text: "Informa os preços.",
      value: null,
      quote: "Consulte nossos preços",
      address: "https://acme.example/precos",
      toConfirm: false,
    };
    const does = { proposed: statement.text, current: null, statementIds: [id], leftOutIds: [] };
    const study = {
      studyId: id,
      state: "READING",
      pass: "REST",
      unread: [],
      createdAt: "2026-12-30T12:00:00.000Z",
      statements: [statement],
      proposals: { does },
    };
    expect(StudySchema.parse(study)).toEqual(study);
    const start = { externalTenantId: "acme", sourceId: "0198f1a0-0000-7000-8000-000000000002" };
    expect(StartStudySchema.parse(start)).toEqual(start);
    expect(accepts(StartStudySchema, { ...start, sourceId: "cardapio.pdf" })).toBe(false);
    expect(accepts(StudySchema, withNewFields(study))).toBe(false);
    expect(accepts(StudySchema, { ...study, statements: [{ ...statement, kind: "LIMIT" }] })).toBe(false);
    expect(accepts(StudySchema, { ...study, proposals: { does: { ...does, statementIds: [] } } })).toBe(
      false,
    );
    const newer = withNewFields({
      ...study,
      state: "ADDED_LATER",
      statements: [withNewFields({ ...statement, kind: "ADDED_LATER" })],
      proposals: { does: withNewFields(does), addedLater: does },
    });
    expect(ReceivedStudySchema.parse(newer)).toEqual({
      ...study,
      state: "UNKNOWN",
      statements: [{ ...statement, kind: "UNKNOWN" }],
    });
    const decided = { ...study, statements: [{ ...statement, decision: "NO" }] };
    expect(StudySchema.parse(decided)).toEqual(decided);
    expect(ReceivedStudySchema.parse(decided)).toEqual(decided);
    const later = { ...study, statements: [{ ...statement, decision: "ADDED_LATER" }] };
    expect(ReceivedStudySchema.parse(later).statements).toEqual([{ ...statement, decision: "UNKNOWN" }]);
    const call = { externalTenantId: "acme", statementId: id, decision: "YES" };
    expect(DecideStatementSchema.parse(call)).toEqual(call);
    expect(accepts(DecideStatementSchema, { ...call, decision: "MAYBE" })).toBe(false);
    const takenBack = { ...call, decision: null };
    expect(DecideStatementSchema.parse(takenBack)).toEqual(takenBack);
    const corrected = { ...call, correction: "Informa os preços do balcão." };
    expect(DecideStatementSchema.parse(corrected)).toEqual(corrected);
    for (const decision of ["NO", null])
    {
      expect(accepts(DecideStatementSchema, { ...corrected, decision })).toBe(false);
    }
  });

  it("says where a statement is from, what the owner wrote in its place, and what is left to ask", () =>
  {
    const id = "0198f1a0-0000-7000-8000-000000000001";
    const correction = { text: "Informa os preços do balcão.", sourceDisagrees: true };
    const statement = {
      id,
      kind: "DOES",
      text: "Informa os preços.",
      value: null,
      quote: "Consulte nossos preços",
      address: "precos.pdf",
      toConfirm: false,
      sourceId: id,
      sourceKind: "FILE",
      title: "Preços",
      page: 2,
      correction,
    };
    const name = { proposed: "Acme", current: null, statementIds: [id] };
    const hours = { weekdays: [1, 2], start: "09:00", end: "18:00" };
    const contactHours = { proposed: [hours], current: [hours], statementIds: [id], leftOutIds: [] };
    const capability = {
      capabilityId: "images",
      rule: "Peça uma foto.",
      settings: { limit: 2 },
      statementIds: [id],
    };
    const study = {
      studyId: id,
      state: "PARTIAL",
      pass: null,
      unread: ["cardapio.jpg"],
      createdAt: "2026-12-30T12:00:00.000Z",
      statements: [statement],
      proposals: { name, contactHours, capabilities: [capability] },
      questions: ["BIGGEST_DISCOUNT"],
      unreadReasons: [{ address: "cardapio.jpg", reason: "NOT_LEGIBLE" }],
    };
    expect(StudySchema.parse(study)).toEqual(study);
    const night = { ...hours, start: "18:00", end: "02:00" };
    for (
      const wrong of [
        { statements: [{ ...statement, page: 0 }] },
        { statements: [{ ...statement, correction: withNewFields(correction) }] },
        { proposals: { contactHours: { ...contactHours, proposed: [night] } } },
        { proposals: { capabilities: [{ ...capability, statementIds: [] }] } },
        { questions: ["ADDED_LATER"] },
        { unreadReasons: [{ address: "cardapio.jpg", reason: "ADDED_LATER" }] },
      ]
    )
    {
      expect(accepts(StudySchema, { ...study, ...wrong })).toBe(false);
    }
    const newer = withNewFields({
      ...study,
      statements: [{ ...statement, sourceKind: "ADDED_LATER" }],
      questions: ["BIGGEST_DISCOUNT", "ADDED_LATER"],
      unreadReasons: [{ address: "cardapio.jpg", reason: "ADDED_LATER" }],
    });
    expect(ReceivedStudySchema.parse(newer)).toEqual({
      ...study,
      statements: [{ ...statement, sourceKind: "UNKNOWN" }],
      // The settings come as they are, with whatever a newer capability added.
      proposals: {
        ...study.proposals,
        capabilities: [{ ...capability, settings: { limit: 2, addedLater: true } }],
      },
      questions: ["BIGGEST_DISCOUNT", "UNKNOWN"],
      unreadReasons: [{ address: "cardapio.jpg", reason: "UNKNOWN" }],
    });
  });

  it("lists the rules in force, and takes one in the owner's own words", () =>
  {
    const ruleId = "0198f1a0-0000-7000-8000-000000000001";
    const rule = {
      ruleId,
      text: "Aos sábados, não aceitamos cartão.",
      origin: "OWNER",
      quote: null,
      address: null,
      externalAgentIds: null,
      confirmedAt: "2026-12-31T12:00:00.000Z",
    };
    const list = {
      rules: [
        rule,
        { ...rule, origin: "STUDY", quote: "sem cartão", address: "https://acme.example/", corrected: true },
      ],
    };
    expect(RuleListSchema.parse(list)).toEqual(list);
    expect(accepts(RuleListSchema, { rules: [withNewFields(rule)] })).toBe(false);
    const newer = withNewFields({ rules: [withNewFields({ ...rule, origin: "ADDED_LATER" })] });
    expect(ReceivedRuleListSchema.parse(newer)).toEqual({ rules: [{ ...rule, origin: "UNKNOWN" }] });
    expect(AddedRuleSchema.parse({ ruleId })).toEqual({ ruleId });
    const call = { externalTenantId: "acme", text: rule.text };
    expect(AddRuleSchema.parse(call)).toEqual({ ...call, externalAgentIds: null });
    expect(ChangeRuleSchema.parse({ ...call, ruleId })).toEqual({ ...call, ruleId });
    for (const [externalAgentIds, accepted] of usedBy)
    {
      expect(accepts(AddRuleSchema, { ...call, externalAgentIds })).toBe(accepted);
      expect(accepts(ChangeRuleSchema, { externalTenantId: "acme", ruleId, externalAgentIds })).toBe(
        accepted,
      );
    }
    expect(accepts(ChangeRuleSchema, { externalTenantId: "acme", ruleId })).toBe(false);
    for (const text of ["", "   ", "x".repeat(1_001)])
    {
      expect(accepts(AddRuleSchema, { ...call, text })).toBe(false);
      expect(accepts(ChangeRuleSchema, { ...call, ruleId, text })).toBe(false);
    }
  });

  it("answers the number of an agent with its codes, and the app ignores new fields", () =>
  {
    const waiting = {
      number: "+5511087654321",
      state: "WAITING_FOR_PHONE",
      since: null,
      qr: "data:image/png;base64,AAAA",
      pairingCode: "ABCD1234",
      wrongPhoneEnding: null,
    };
    expect(AgentNumberSchema.parse(waiting)).toEqual(waiting);
    expect(accepts(AgentNumberSchema, withNewFields(waiting))).toBe(false);
    expect(ReceivedAgentNumberSchema.parse(withNewFields(waiting))).toEqual(waiting);
    expect(ReceivedAgentNumberSchema.parse({ ...waiting, state: "ADDED_LATER" })).toMatchObject({
      state: "UNKNOWN",
    });
    for (
      const wrong of [{ qr: "2@text-of-the-code" }, { wrongPhoneEnding: "+5511087654321" }, { number: "Ana" }]
    )
    {
      expect(accepts(AgentNumberSchema, { ...waiting, ...wrong })).toBe(false);
    }
    for (const oldDevice of [null, { name: null }, { name: "Google Chrome" }])
    {
      const changed = { ...waiting, oldDevice };
      expect(ConnectedNumberSchema.parse(changed)).toEqual(changed);
      expect(ReceivedConnectedNumberSchema.parse(withNewFields(changed))).toEqual(changed);
    }
    expect(accepts(AgentNumberSchema, { ...waiting, oldDevice: null })).toBe(false);
  });

  it("connects an app with the agents that it may call, up to 50", () =>
  {
    const app = { externalTenantId: "acme", name: "Shop" };
    const grants = Array.from({ length: 51 }, (_, index) => ({
      externalAgentId: `agent-${String(index)}`,
      receivesUnrequested: index === 0,
      changesAgent: false,
    }));
    for (const accepted of [app, { ...app, grants: [] }, { ...app, grants: grants.slice(0, 50) }])
    {
      expect(CreateAppSchema.parse(accepted)).toEqual(accepted);
    }
    expect(accepts(CreateAppSchema, { ...app, grants })).toBe(false);
  });

  it.each([
    ["the same agent twice", [
      { externalAgentId: "reception", receivesUnrequested: false, changesAgent: true },
      { externalAgentId: "reception", receivesUnrequested: true, changesAgent: true },
    ]],
    ["an agent without what the app may do there", [{ externalAgentId: "reception" }]],
    ["no list", null],
  ])("refuses to connect an app with %s", (_name, grants) =>
  {
    expect(accepts(CreateAppSchema, { externalTenantId: "acme", name: "Shop", grants })).toBe(false);
  });

  it.each([
    ["without a change", {}],
    ["with an address that is not HTTPS", { webhookUrl: "http://acme.example/notices" }],
    ["with a secret of its own", { name: "Shop", webhookSecret: "whsec_acme" }],
  ])("refuses to change a connected app %s", (_name, change) =>
  {
    const appId = "01900000-0000-7000-8000-000000000001";
    expect(accepts(ChangeAppSchema, { externalTenantId: "acme", appId, ...change })).toBe(false);
  });
});
