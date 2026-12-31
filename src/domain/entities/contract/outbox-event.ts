import { z } from "zod";
import { GroupIdSchema, GroupParticipationSchema } from "./group.ts";
import { MessageSchema, ReceivedMessageSchema } from "./message.ts";
import { ProposedOutcomeSchema, ReceivedProposedOutcomeSchema } from "./outcome.ts";
import {
  AddressSchema,
  KnownPersonSchema,
  PersonReferenceSchema,
  ReceivedAddressSchema,
  ReceivedKnownPersonSchema,
  ReceivedPersonReferenceSchema,
} from "./person.ts";
import { CursorSchema, UnknownValueSchema, UtcInstantSchema } from "./values.ts";
import {
  ApprovalSchema,
  ParticipantSchema,
  ReceivedApprovalSchema,
  ReceivedParticipantSchema,
  ReceivedWorkRequesterSchema,
  ReceivedWorkSchema,
  WorkRequesterSchema,
  WorkSchema,
} from "./work.ts";

/** The headers of a delivery, the same of every signed notice. */
export { webhookHeaders as outboxEventHeaders } from "../webhook/event-envelope.ts";

const eventFields = {
  /** The same event may arrive twice, and its id tells it apart. */
  id: z.uuidv7(),
  externalTenantId: z.string().min(1),
  createdAt: UtcInstantSchema,
};

/** Every notice is about one agent, except the one that tries an app. */
const agentFields = { ...eventFields, externalAgentId: z.string().min(1) };

const workEventFields = {
  ...agentFields,
  workId: z.uuidv7(),
  /** Null when the work started in a chat. */
  externalRequestId: z.string().nullable(),
  /** It grows within the work and may skip numbers, because erasing a person deletes the events about them. */
  sequence: z.int().positive(),
};

const withoutWork = { workId: z.null(), externalRequestId: z.null(), sequence: z.null() };

/** An event of the agent, not of a piece of work. It has no order and never holds back another event. */
const agentEventFields = { ...agentFields, ...withoutWork };

/** The tenant's app is tried whatever the agents that it may call, so it names none. */
const appEventFields = { ...eventFields, ...withoutWork };

const questionAskedFields = {
  questionId: z.uuidv7(),
  question: z.string().min(1),
  /** After it, the Runtime asks the tenant's team. */
  answerBy: UtcInstantSchema,
};
const deadlinePassedFields = { deadline: UtcInstantSchema };
const workReopenedFields = { reason: z.string().min(1) };
/** Only the ids, because everything else about the person is gone. */
const personErasedFields = {
  personId: z.uuidv7(),
  externalPersonId: z.string().nullable(),
  erasedAt: UtcInstantSchema,
};

const PersonOrGroupSchema = z.union([
  z.strictObject({ person: PersonReferenceSchema }),
  z.strictObject({ groupId: GroupIdSchema }),
]);
const ReceivedPersonOrGroupSchema = z.union([
  z.object({ person: ReceivedPersonReferenceSchema }),
  z.object({ groupId: z.string() }),
]);

/** The person or the group that a piece of work is for; null when it is the app's own. */
const ForWhomSchema = PersonOrGroupSchema.nullable();
const ReceivedForWhomSchema = ReceivedPersonOrGroupSchema.nullable();

/** Where the updates of a piece of work go: to a group, or to a person in private, by the Runtime's own id. */
export const UpdatesGoToSchema = z.union([
  z.strictObject({ groupId: GroupIdSchema }),
  z.strictObject({ personId: z.uuidv7() }),
]);
export type UpdatesGoTo = z.infer<typeof UpdatesGoToSchema>;
const ReceivedUpdatesGoToSchema = z.union([
  z.object({ groupId: z.string() }),
  z.object({ personId: z.uuidv7() }),
]);

/** What someone wrote about work that had already ended, and whom to tell. */
const MessageAfterCloseSchema = z.strictObject({
  message: MessageSchema,
  /** Whom the work was done for; null when it was for nobody, and absent when the Runtime did not say. */
  requester: WorkRequesterSchema.nullable().optional(),
  /** Where an update of the work would go when they wrote. Null when it has nowhere to go; absent when not said. */
  updatesGoTo: UpdatesGoToSchema.nullable().optional(),
});
const ReceivedMessageAfterCloseSchema = z.object({
  message: ReceivedMessageSchema,
  requester: ReceivedWorkRequesterSchema.nullable().optional(),
  updatesGoTo: ReceivedUpdatesGoToSchema.nullable().optional(),
});

/** Who talked, and with whom: the person, or the group where it was said. Never what was said. */
const TalkedWithSchema = z.strictObject({
  talked: PersonReferenceSchema,
  forPerson: PersonReferenceSchema.nullable(),
  groupId: GroupIdSchema.nullable(),
}).refine(
  (talk) => talk.forPerson !== null || talk.groupId !== null,
  "Someone talks with a person or in a group.",
);

/** Whether an address exists on its channel. A check without an answer is never told. */
export const ContactCheckResultSchema = z.enum(["REGISTERED", "UNREGISTERED"]);

/** Whether someone of the team wrote in it by hand, or the Runtime passed it to them. */
export const ConversationWithTeamCauseSchema = z.enum(["TEAM_TYPED", "HANDOVER"]);
/** Whether the app returned it, or someone of the team told the Runtime to go on. */
export const ConversationBackCauseSchema = z.enum(["APP", "TEAM_MESSAGE"]);

/** Whether the number was unlinked on its phone, or the Runtime tried for hours to connect it again and stopped. */
export const NumberStoppedReasonSchema = z.enum(["UNLINKED", "GAVE_UP"]);

const conversationWithTeamFields = {
  conversationId: z.uuidv7(),
  /** What the team needs to know to go on; only when the Runtime passed the conversation. */
  summary: z.string().min(1).optional(),
};

/** Someone who entered a group by writing there, and what the app needs to know to welcome them. */
const groupMemberJoinedFields = {
  groupName: z.string(),
  /** The message that they wrote. */
  sourceMessageId: z.uuidv7(),
  /** Whether nobody else was in the group for the Runtime until now. */
  firstMember: z.boolean(),
  /** Whether the Runtime did not know them before this message. */
  newPerson: z.boolean(),
  /** Whether they already wrote to the Runtime in private. */
  talkedInPrivate: z.boolean(),
  /** Whether the group is on a person's own number, and not on the agent's. */
  personalAccount: z.boolean(),
};
/** In a BLOCKED group nobody enters. */
const EnteredGroupParticipationSchema = GroupParticipationSchema.exclude(["BLOCKED"]);

const requestedApprovalFields = { approvalId: true, waitingFor: true } as const;

export const OutboxEventNameSchema = z.enum([
  "WORK_STARTED",
  "QUESTION_ASKED",
  "APPROVAL_REQUESTED",
  "CONFIRMATION_REQUESTED",
  "DEADLINE_PASSED",
  "PERSON_UNREACHABLE",
  "CONTACT_REFUSED",
  "SEND_UNCERTAIN",
  "PARTICIPANT_CHANGED",
  "WORK_CLOSED",
  "WORK_REOPENED",
  "MESSAGE_AFTER_CLOSE",
  "PERSON_ERASED",
  "TALKED_WITH",
  "CONTACT_CHECKED",
  "DO_NOT_CONTACT",
  "ADDRESS_PROVEN",
  "CONVERSATION_WITH_TEAM",
  "CONVERSATION_BACK",
  "GROUP_MEMBER_JOINED",
  "NUMBER_STOPPED",
  "GROUP_QUIET",
  "APP_TRIED",
]);

/** The notices that the Runtime only sends to an app that asked for them. */
export const AppNoticeSchema = OutboxEventNameSchema.extract([
  "TALKED_WITH",
  "CONTACT_CHECKED",
  "GROUP_MEMBER_JOINED",
  "NUMBER_STOPPED",
]);
export type AppNotice = z.infer<typeof AppNoticeSchema>;

export const AppNoticesSchema = z.array(AppNoticeSchema)
  .refine((notices) => new Set(notices).size === notices.length, "A notice is listed once.")
  .default([]);

/** The app's own name of what a work came from, such as an entry of one of its lists. */
export const OriginReferenceSchema = z.string().min(1).max(200);

/** What the Runtime tells the app, kept until it is delivered and available to fetch afterwards. */
export const OutboxEventSchema = z.discriminatedUnion("event", [
  z.strictObject({
    ...workEventFields,
    event: z.literal("WORK_STARTED"),
    payload: z.strictObject({
      work: WorkSchema,
      /**
       * What the work came from, as a tool of the app named it when the person asked for it. The Runtime only
       * carries it. Absent when the work came from nothing named.
       */
      originReference: OriginReferenceSchema.optional(),
      forWhom: ForWhomSchema,
    }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("QUESTION_ASKED"),
    payload: z.strictObject(questionAskedFields),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("APPROVAL_REQUESTED"),
    /** Sent when an OK starts to wait, and again when whom it waits for changes. */
    payload: z.strictObject({
      forWhom: ForWhomSchema,
      approval: ApprovalSchema.required(requestedApprovalFields),
    }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("CONFIRMATION_REQUESTED"),
    payload: z.strictObject({ outcome: ProposedOutcomeSchema }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("DEADLINE_PASSED"),
    payload: z.strictObject(deadlinePassedFields),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("PERSON_UNREACHABLE"),
    payload: z.strictObject({ person: KnownPersonSchema }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("CONTACT_REFUSED"),
    payload: z.strictObject({ person: KnownPersonSchema }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("SEND_UNCERTAIN"),
    payload: z.strictObject({ messageId: z.uuidv7(), person: KnownPersonSchema.nullable() }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("PARTICIPANT_CHANGED"),
    /** Sent when the participant first replies, answers a notice, is held for the next day, is chosen or gets an outcome. */
    payload: z.strictObject({ forWhom: ForWhomSchema, participant: ParticipantSchema }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("WORK_CLOSED"),
    payload: z.strictObject({ work: WorkSchema, forWhom: ForWhomSchema }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("WORK_REOPENED"),
    payload: z.strictObject({ ...workReopenedFields, forWhom: ForWhomSchema }),
  }),
  z.strictObject({
    ...workEventFields,
    event: z.literal("MESSAGE_AFTER_CLOSE"),
    payload: MessageAfterCloseSchema,
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("PERSON_ERASED"),
    payload: z.strictObject(personErasedFields),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("TALKED_WITH"),
    payload: TalkedWithSchema,
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("CONTACT_CHECKED"),
    payload: z.strictObject({
      person: PersonReferenceSchema,
      address: z.e164(),
      result: ContactCheckResultSchema,
    }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("DO_NOT_CONTACT"),
    /** They asked not to be written to: the Runtime only answers what they write, until they say that it may write again. */
    payload: z.strictObject({ person: PersonReferenceSchema }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("ADDRESS_PROVEN"),
    /** The answer to ProveAddress. Nothing moved yet: IdentifyPerson gives the address to the person. */
    payload: z.strictObject({
      person: PersonReferenceSchema,
      address: AddressSchema,
      /** Whose address it is now, or null when it is nobody's. */
      currentPerson: PersonReferenceSchema.nullable(),
      /** The open work of that person, for them or with them in it. While there is any, the address does not move. */
      openWorkIds: z.array(z.uuidv7()),
    }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("CONVERSATION_WITH_TEAM"),
    /** The Runtime stays quiet in this conversation, with the person or of the group, until it comes back. */
    payload: z.strictObject({
      ...conversationWithTeamFields,
      withWhom: PersonOrGroupSchema,
      cause: ConversationWithTeamCauseSchema,
    }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("CONVERSATION_BACK"),
    /** The Runtime answers again in this conversation. */
    payload: z.strictObject({ conversationId: z.uuidv7(), cause: ConversationBackCauseSchema }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("GROUP_MEMBER_JOINED"),
    /** Sent once for each person who enters a group by writing there, never for whom the app puts in it. */
    payload: z.strictObject({
      ...groupMemberJoinedFields,
      groupId: GroupIdSchema,
      person: z.strictObject({ personId: z.uuidv7(), externalPersonId: z.string().min(1).optional() }),
      participation: EnteredGroupParticipationSchema,
    }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("NUMBER_STOPPED"),
    /**
     * The number of the agent answers nobody until somebody connects it again. Never sent for a connection that is only
     * being tried again, nor for one that was disconnected through the API.
     */
    payload: z.strictObject({ reason: NumberStoppedReasonSchema }),
  }),
  z.strictObject({
    ...agentEventFields,
    event: z.literal("GROUP_QUIET"),
    /** The answer to RequestGroupQuietNotice, sent once: nobody has written in the group for the time it said. */
    payload: z.strictObject({ groupId: GroupIdSchema }),
  }),
  /** Someone tried the app. It asks for nothing, and answering it as any other is enough. */
  z.strictObject({ ...appEventFields, event: z.literal("APP_TRIED"), payload: z.strictObject({}) }),
]);
export type OutboxEvent = z.infer<typeof OutboxEventSchema>;

/** An event that the Runtime started sending after this version of the SDK, with its own name and payload kept. */
const UnknownEventSchema = z.object({
  ...eventFields,
  externalAgentId: z.string().min(1).optional(),
  workId: z.uuidv7().nullable(),
  externalRequestId: z.string().nullable(),
  sequence: z.int().positive().nullable(),
  event: z.string().refine((name) => !OutboxEventNameSchema.safeParse(name).success),
  payload: z.record(z.string(), z.json()),
}).transform(({ event, ...fields }) => ({ ...fields, event: "UNKNOWN" as const, unknownEvent: event }));

/** An event as an app reads it: what a newer Runtime added is ignored or comes as UNKNOWN, and never fails. */
export const ReceivedOutboxEventSchema = z.union([
  z.discriminatedUnion("event", [
    z.object({
      ...workEventFields,
      event: z.literal("WORK_STARTED"),
      payload: z.object({
        work: ReceivedWorkSchema,
        originReference: z.string().optional(),
        forWhom: ReceivedForWhomSchema,
      }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("QUESTION_ASKED"),
      payload: z.object(questionAskedFields),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("APPROVAL_REQUESTED"),
      payload: z.object({
        forWhom: ReceivedForWhomSchema,
        approval: ReceivedApprovalSchema.required(requestedApprovalFields),
      }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("CONFIRMATION_REQUESTED"),
      payload: z.object({ outcome: ReceivedProposedOutcomeSchema }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("DEADLINE_PASSED"),
      payload: z.object(deadlinePassedFields),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("PERSON_UNREACHABLE"),
      payload: z.object({ person: ReceivedKnownPersonSchema }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("CONTACT_REFUSED"),
      payload: z.object({ person: ReceivedKnownPersonSchema }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("SEND_UNCERTAIN"),
      payload: z.object({ messageId: z.uuidv7(), person: ReceivedKnownPersonSchema.nullable() }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("PARTICIPANT_CHANGED"),
      payload: z.object({ forWhom: ReceivedForWhomSchema, participant: ReceivedParticipantSchema }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("WORK_CLOSED"),
      payload: z.object({ work: ReceivedWorkSchema, forWhom: ReceivedForWhomSchema }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("WORK_REOPENED"),
      payload: z.object({ ...workReopenedFields, forWhom: ReceivedForWhomSchema }),
    }),
    z.object({
      ...workEventFields,
      event: z.literal("MESSAGE_AFTER_CLOSE"),
      payload: ReceivedMessageAfterCloseSchema,
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("PERSON_ERASED"),
      payload: z.object(personErasedFields),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("TALKED_WITH"),
      payload: z.object({
        talked: ReceivedPersonReferenceSchema,
        forPerson: ReceivedPersonReferenceSchema.nullable(),
        groupId: z.string().nullable(),
      }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("CONTACT_CHECKED"),
      payload: z.object({
        person: ReceivedPersonReferenceSchema,
        address: z.string(),
        result: ContactCheckResultSchema.or(UnknownValueSchema),
      }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("DO_NOT_CONTACT"),
      payload: z.object({ person: ReceivedPersonReferenceSchema }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("ADDRESS_PROVEN"),
      payload: z.object({
        person: ReceivedPersonReferenceSchema,
        address: ReceivedAddressSchema,
        currentPerson: ReceivedPersonReferenceSchema.nullable(),
        openWorkIds: z.array(z.uuidv7()),
      }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("CONVERSATION_WITH_TEAM"),
      payload: z.object({
        ...conversationWithTeamFields,
        withWhom: ReceivedPersonOrGroupSchema,
        cause: ConversationWithTeamCauseSchema.or(UnknownValueSchema),
      }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("CONVERSATION_BACK"),
      payload: z.object({
        conversationId: z.uuidv7(),
        cause: ConversationBackCauseSchema.or(UnknownValueSchema),
      }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("GROUP_MEMBER_JOINED"),
      payload: z.object({
        ...groupMemberJoinedFields,
        groupId: z.string(),
        person: z.object({ personId: z.uuidv7(), externalPersonId: z.string().optional() }),
        participation: EnteredGroupParticipationSchema.or(UnknownValueSchema),
      }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("NUMBER_STOPPED"),
      payload: z.object({ reason: NumberStoppedReasonSchema.or(UnknownValueSchema) }),
    }),
    z.object({
      ...agentEventFields,
      event: z.literal("GROUP_QUIET"),
      payload: z.object({ groupId: z.string() }),
    }),
    z.object({ ...appEventFields, event: z.literal("APP_TRIED"), payload: z.object({}) }),
  ]),
  UnknownEventSchema,
]);
export type ReceivedOutboxEvent = z.infer<typeof ReceivedOutboxEventSchema>;

/** The answer to ListOutboxEvents. A null cursor ends the list. */
export const OutboxEventPageSchema = z.strictObject({
  events: z.array(OutboxEventSchema),
  next: CursorSchema.nullable(),
});
export type OutboxEventPage = z.infer<typeof OutboxEventPageSchema>;

export const ReceivedOutboxEventPageSchema = z.object({
  events: z.array(ReceivedOutboxEventSchema),
  next: CursorSchema.nullable(),
});
export type ReceivedOutboxEventPage = z.infer<typeof ReceivedOutboxEventPageSchema>;
