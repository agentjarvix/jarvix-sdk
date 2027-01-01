import { z } from "zod";
import { agentReference } from "./agent-reference.ts";
import { AddressSchema } from "./person.ts";
import {
  ExternalIdSchema,
  InstantSchema,
  NameSchema,
  ShortTextSchema,
  TextSchema,
  UtcInstantSchema,
} from "./values.ts";

/** A phone in international format: a plus sign, the country code and only digits. In Brazil, with or without the 9. */
export const TeamPhoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/u);

/** Where the tenant's agents reach someone of the team or an owner: a WhatsApp number in international format. */
export const TeamAddressesSchema = z.array(AddressSchema).min(1).max(10);

/** An address of someone on the team, as the Runtime answers it. */
export const TeamMemberAddressSchema = z.strictObject({
  ...AddressSchema.shape,
  /** When whoever answered an introduction on it said that it is not their number; null when nobody did. */
  wrongNumberAt: UtcInstantSchema.nullable(),
});
export type TeamMemberAddress = z.infer<typeof TeamMemberAddressSchema>;

/**
 * Whether an agent can ask the person now, which each agent of the tenant has on its own. Nothing but the introduction
 * reaches someone before they confirm.
 */
export const TeamMemberStateSchema = z.enum([
  /** The agent introduces itself within the hours it may write first, and waits for the person's yes. */
  "INVITED",
  "CONFIRMED",
  /** Whoever answered the introduction said it is not their number. */
  "WRONG_NUMBER",
  /** The person said they do not want to help. */
  "REFUSED",
]);
export type TeamMemberState = z.infer<typeof TeamMemberStateSchema>;

/** Someone on the list of people whom the tenant's agents ask for help, the same list for all of them. */
export const TeamMemberSchema = z.strictObject({
  memberId: z.uuid(),
  name: NameSchema,
  addresses: z.array(TeamMemberAddressSchema).min(1),
  /** What they take care of, such as "preços e pagamentos". Null when nothing in particular. */
  subject: ShortTextSchema.nullable(),
  /** May answer questions that the agent does not know. */
  mayAnswer: z.boolean(),
  /** May give the OK that the agent waits for before it does something. */
  mayApprove: z.boolean(),
  /** May take over a conversation. */
  mayTake: z.boolean(),
  isOwner: z.boolean(),
  /** From 1, in the order the agents ask. */
  position: z.int().positive(),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

export const TeamSchema = z.strictObject({ members: z.array(TeamMemberSchema) });
export type Team = z.infer<typeof TeamSchema>;

/** Someone of the team as one agent has them. */
export const AgentTeamMemberSchema = z.strictObject({
  memberId: z.uuid(),
  state: TeamMemberStateSchema,
  stateSince: UtcInstantSchema,
  /**
   * When they first wrote to this agent; null while they did not. Until an owner does, the agent sends nothing to their
   * number.
   */
  firstWroteAt: UtcInstantSchema.nullable(),
});
export type AgentTeamMember = z.infer<typeof AgentTeamMemberSchema>;

/** The people on the team's list as one agent has them, in its order. An owner who is not on it is only in Agent. */
export const AgentTeamSchema = z.strictObject({ members: z.array(AgentTeamMemberSchema) });
export type AgentTeam = z.infer<typeof AgentTeamSchema>;

const teamMemberFields = {
  name: NameSchema,
  /** A change takes the place of all the earlier ones. */
  addresses: TeamAddressesSchema,
  subject: ShortTextSchema.nullable(),
  mayAnswer: z.boolean(),
  mayApprove: z.boolean(),
  mayTake: z.boolean(),
};

const memberReferenceFields = { externalTenantId: ExternalIdSchema, memberId: z.uuid() };

/**
 * Puts someone at the end of the list. They start `INVITED` with each agent, which introduces itself within the
 * hours it may write first. An owner is confirmed already with the agents that they wrote to, and gets no introduction.
 *
 * Refused with `invalid_phone` when an address is not a WhatsApp number in international format, `phone_taken` when
 * someone on the list has the same phone, also written with or without the ninth digit in Brazil, and `own_number`
 * when it is the number of one of the tenant's agents.
 */
export const AddTeamMemberSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...teamMemberFields,
  subject: teamMemberFields.subject.optional(),
});
export type AddTeamMember = z.infer<typeof AddTeamMemberSchema>;

/**
 * Changes any of the fields. A new phone makes the person `INVITED` again, and the agents introduce themselves again.
 */
export const ChangeTeamMemberSchema = z.strictObject({
  ...memberReferenceFields,
  ...z.strictObject(teamMemberFields).partial().shape,
});
export type ChangeTeamMember = z.infer<typeof ChangeTeamMemberSchema>;

/** Takes someone off the list. An owner stays an owner. */
export const RemoveTeamMemberSchema = z.strictObject(memberReferenceFields);
export type RemoveTeamMember = z.infer<typeof RemoveTeamMemberSchema>;

/** The new order of the list: every member, each once. Refused with `order_mismatch` otherwise. */
export const OrderTeamSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  memberIds: z.array(z.uuid()).max(200),
});
export type OrderTeam = z.infer<typeof OrderTeamSchema>;

/** How one agent chooses whom to ask, and what it does when nobody answers. */
const teamSettingsFields = {
  /** Who knows the subject first and then the list's order, or only the list's order. */
  routing: z.enum(["SUBJECT_THEN_ORDER", "ORDER"]),
  /** How long it waits for each person, counted only within the hours it may write first. */
  waitMinutes: z.int().min(5).max(1440),
  /** When that time is over: ask the next person, or go on waiting for the same one. */
  whenNoAnswer: z.enum(["NEXT", "SAME"]),
  /** Whether the tenant's owners get an email when a question waits for nobody. */
  emailOwners: z.boolean(),
};

export const TeamSettingsSchema = z.strictObject({
  ...teamSettingsFields,
  /**
   * The owner that the agent would ask now because nobody on the list can answer: nobody on it, nobody confirmed,
   * nobody who may answer. The owner who confirmed first, unless they are on the list and may not answer. Null when
   * someone on the list can answer, or no owner is confirmed.
   */
  ownerFallback: z.strictObject({
    externalPersonId: ExternalIdSchema.nullable(),
    addresses: z.array(AddressSchema),
  })
    .nullable(),
});
export type TeamSettings = z.infer<typeof TeamSettingsSchema>;

export const ChangeTeamSettingsSchema = z.strictObject({
  ...agentReference,
  ...z.strictObject(teamSettingsFields).partial().shape,
});
export type ChangeTeamSettings = z.infer<typeof ChangeTeamSettingsSchema>;

/** What became of a question for the team. The last two are of a question that is over. */
export const TeamQuestionReasonSchema = z.enum([
  /** Someone is asked, or the agent waits for one of them to be free. */
  "ASKING",
  /** Nobody can be asked: the list is empty, and no owner wrote to the agent. */
  "NOBODY_ON_LIST",
  /** Nobody can be asked: the list has people, and none who confirmed may answer. */
  "NOBODY_CONFIRMED",
  /** Everyone who can answer was asked, and nobody did in their time. */
  "NOBODY_ANSWERED",
  "ANSWERED",
  "CLOSED_UNANSWERED",
]);
export type TeamQuestionReason = z.infer<typeof TeamQuestionReasonSchema>;

/** What an agent did not know and asks its team. It never says who asked. */
export const TeamQuestionSchema = z.strictObject({
  questionId: z.uuidv7(),
  text: z.string(),
  reason: TeamQuestionReasonSchema,
  /**
   * Whom the agent asked, in the order it did. Null stands for someone who left the team since. An owner who is not on
   * the list has an id that the list does not have.
   */
  askedMemberIds: z.array(z.uuid().nullable()),
  /** When the last of them was asked; null while nobody was. */
  askedSince: UtcInstantSchema.nullable(),
  /** Whether the last of them is on the list, or an owner asked because nobody on it can answer. Null as above. */
  askedVia: z.enum(["LIST", "OWNER"]).nullable(),
  /** Whether the agent wrote to whoever asked since the question came up. */
  customerTold: z.boolean(),
  createdAt: UtcInstantSchema,
  closedAt: UtcInstantSchema.nullable(),
  /** Where it was asked: only when the call says that whoever looks may read conversations. */
  conversationId: z.uuid().optional(),
});
export type TeamQuestion = z.infer<typeof TeamQuestionSchema>;

/** The most recent first. */
export const TeamQuestionsSchema = z.strictObject({ questions: z.array(TeamQuestionSchema) });
export type TeamQuestions = z.infer<typeof TeamQuestionsSchema>;

/** The questions that wait and, with `since`, also those that were over from then on. */
export const ListTeamQuestionsSchema = z.strictObject({
  ...agentReference,
  since: InstantSchema.optional(),
  /** Who looks, as the app knows them: an owner or whoever answers customers may read the conversation. */
  role: z.enum(["OWNER", "SUPPORT", "OTHER"]).default("OTHER"),
});
export type ListTeamQuestions = z.infer<typeof ListTeamQuestionsSchema>;

/**
 * The answer that someone gives on a screen instead of on WhatsApp. Whoever was asked is told that it is no longer
 * needed. Refused with `unknown_question` when no such question waits, and `already_answered` when it has an answer.
 */
export const AnswerTeamQuestionSchema = z.strictObject({
  ...agentReference,
  questionId: z.uuidv7(),
  text: TextSchema,
});
export type AnswerTeamQuestion = z.infer<typeof AnswerTeamQuestionSchema>;

/** The agent has the answer and goes on with it by itself. */
export const TeamAnswerAcceptedSchema = z.strictObject({ status: z.literal("ACCEPTED") });
export type TeamAnswerAccepted = z.infer<typeof TeamAnswerAcceptedSchema>;
