import { z } from "zod";
import { agentReference } from "./agent-reference.ts";
import { AgentCapabilitiesSchema } from "./capability-settings.ts";
import { AddressSchema, hasDistinctPeople, PersonReferenceSchema } from "./person.ts";
import {
  AnswerMinutesSchema,
  LocaleSchema,
  NameSchema,
  ShortTextSchema,
  TextSchema,
  TimeZoneSchema,
} from "./values.ts";

/** A period of the week in the agent's time zone; weekdays go from 1, Monday, to 7, Sunday. */
export const ContactHoursSchema = z.strictObject({
  weekdays: z.array(z.int().min(1).max(7)).min(1).max(7),
  start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u),
  end: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/u),
}).refine((hours) => hours.start < hours.end, { path: ["end"], error: "The hours end after they start." });
export type ContactHours = z.infer<typeof ContactHoursSchema>;

/** How the agent presents itself and speaks. A field left out has the neutral default. */
export const PersonalitySchema = z.strictObject({
  name: NameSchema.optional(),
  tone: ShortTextSchema.optional(),
  personality: ShortTextSchema.optional(),
  /** Whether it says that it is a virtual assistant. */
  disclosesVirtualAssistant: z.boolean().optional(),
  /** What it does with a subject outside its work. */
  otherSubjects: ShortTextSchema.optional(),
  /** What it is there to do. */
  does: TextSchema.optional(),
  /** What it is told not to do. It guides the model; what can never happen needs a capability's limit or an OK. */
  doesNot: TextSchema.optional(),
});
export type Personality = z.infer<typeof PersonalitySchema>;

/** An action that needs an OK with this agent, even when the platform leaves it free. */
export const ApprovalRequirementSchema = z.strictObject({
  action: NameSchema,
  /** Who gives the OK. */
  approver: PersonReferenceSchema,
});
export type ApprovalRequirement = z.infer<typeof ApprovalRequirementSchema>;

export const ApprovalRequirementsSchema = z.array(ApprovalRequirementSchema).max(50);

export const RetentionDaysSchema = z.int().positive();

/** How many people the Runtime talks to at the same time for one work. */
export const MaximumActiveContactsSchema = z.int().positive();

/** How many documents and links each person, or each group, keeps with the agent at a time. */
export const KeptDocumentsLimitSchema = z.int().min(1).max(10_000);

/** Who decides in work opened in a group, when nobody is named: only the member who asked, or any member. */
export const GroupWorkDecidedBySchema = z.enum(["REQUESTER", "ANY_MEMBER"]);

/**
 * On whose behalf the agent writes to someone else when a person asks it to: the business, which is the tenant, or
 * whoever asked.
 */
export const SpeaksForSchema = z.enum(["BUSINESS", "REQUESTER"]);
export type SpeaksFor = z.infer<typeof SpeaksForSchema>;

/**
 * When the Runtime speaks in a group without being called: about the work in progress there, or whenever it is certain
 * that it helps.
 */
export const GroupSpeaksBySelfSchema = z.enum(["WORK_IN_PROGRESS", "CAN_HELP"]);

export const GroupSpeaksBySelfListSchema = z.array(GroupSpeaksBySelfSchema).max(2)
  .refine((reasons) => new Set(reasons).size === reasons.length, "Each reason is listed once.");

/** What the Runtime never keeps in its memory, each one in plain words, such as "anything clinical". */
export const MemoryExcludedSubjectsSchema = z.array(ShortTextSchema).max(20);

/** The people who may see all that the agent has, and not only their own. */
export const AgentDataPeopleSchema = z.array(PersonReferenceSchema).max(50)
  .refine(hasDistinctPeople, "A person is listed once.");

/**
 * Whom the agent answers in a private conversation: anyone; only those named, by the team, the agent's
 * data or the list of numbers; or also whom an app registered. Whoever is part of open work always gets an
 * answer. In a group, any member who calls it does.
 */
export const AnswersSchema = z.enum(["ANYONE", "NAMED", "REGISTERED"]);
export type Answers = z.infer<typeof AnswersSchema>;

/**
 * When the team answers and the agent steps aside, in the agent's time zone, groups included. It then finishes the
 * conversations it had started, and starts no other.
 */
export const TeamHoursSchema = z.array(ContactHoursSchema).min(1).max(50);

/**
 * Where the agent sends a person whose question the documents do not answer: to the tenant's team, which needs the
 * capability human-handover on, to a telephone or to a page.
 */
export const NotFoundPlaceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("TEAM") }),
  z.strictObject({
    kind: z.literal("PHONE"),
    /** With the country code. The person reads it as it is written here. */
    number: z.string().max(40).regex(/^\+[1-9](?:[ ()-]*\d){6,14}$/u),
  }),
  z.strictObject({ kind: z.literal("LINK"), url: z.url({ protocol: /^https?$/u }).max(2_000) }),
]);
export type NotFoundPlace = z.infer<typeof NotFoundPlaceSchema>;

/**
 * The people whom the agent answers, besides the people that were named: each by the app's id or the Runtime's, or by
 * an address, such as a telephone that somebody pasted. An address that nobody has yet becomes a new person. Whoever is
 * on the list is answered on every channel where the agent recognizes them. Two entries of the same person, such as a
 * phone written with and without the ninth digit in Brazil, are one person.
 */
export const AnsweredPeopleSchema = z.array(z.union([PersonReferenceSchema, AddressSchema]));

/** The most that the models and the machines may cost, in US dollars. Null is no maximum. */
export const SpendingLimitSchema = z.number().nonnegative().max(1_000_000);

/**
 * What a maximum counts: TOTAL, all that was spent since the first day, or MONTH, what was spent since the month began,
 * in UTC. One that is sent without it is TOTAL. Once a maximum of MONTH is reached, work starts again with the next month.
 */
export const SpendingLimitPeriodSchema = z.enum(["TOTAL", "MONTH"]);
export type SpendingLimitPeriod = z.infer<typeof SpendingLimitPeriodSchema>;

/**
 * How many messages one person may send to the agent on the web channel in 24 hours. One more is refused with 429, which
 * says when they may write again. It fits a 32-bit integer.
 */
export const WebDailyMessageLimitSchema = z.int().positive().max(2_147_483_647);

interface WhomItAnswers
{
  readonly answers?: Answers | null | undefined;
  readonly answersStrangers?: boolean | null | undefined;
}

function saysWhomOnce({ answers, answersStrangers }: WhomItAnswers): boolean
{
  return answers === undefined || answersStrangers === undefined;
}

const saidTwice = { path: ["answersStrangers"], error: "Whom it answers is said once, by answers." };

/** An agent in SETUP answers nobody. It leaves it when a change says leaveSetup, and never goes back. */
export const AgentStatusSchema = z.enum(["SETUP", "ACTIVE", "INACTIVE"]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

const contactHours = z.array(ContactHoursSchema).min(1).max(50);

/** The services that an agent uses, by name, among those that its platform offers. */
const ServicesSchema = z.array(NameSchema).refine(
  (names) => new Set(names).size === names.length,
  "A service is listed once.",
);

/**
 * Creates an agent of the tenant, in SETUP, with whatever is already known of it. An agent has its own people,
 * conversations, memory and number, which no other agent of the tenant sees.
 */
export const CreateAgentSchema = z.strictObject({
  ...agentReference,
  name: NameSchema,
  personality: PersonalitySchema.optional(),
  /** When the Runtime may write first. */
  contactHours: contactHours.optional(),
  timeZone: TimeZoneSchema.optional(),
  locale: LocaleSchema.optional(),
  /** Without it, conversations and memories are kept until someone asks to erase them. */
  retentionDays: RetentionDaysSchema.optional(),
  approvalRequirements: ApprovalRequirementsSchema.optional(),
  appAnswerMinutes: AnswerMinutesSchema.default(30),
  maximumActiveContacts: MaximumActiveContactsSchema.default(3),
  /** Whether the Runtime takes part in groups. While it is off, every group is as if it were blocked. */
  groupsEnabled: z.boolean().default(false),
  /** Being called always gets an answer; an empty list is only that. */
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema.default(["WORK_IN_PROGRESS"]),
  /** Whose word changes the objective or gives an OK there. */
  groupWorkDecidedBy: GroupWorkDecidedBySchema.default("REQUESTER"),
  /**
   * BUSINESS never gives the other person the telephone or the full name of whoever asked. A change holds from the next
   * person that the agent writes to.
   */
  speaksFor: SpeaksForSchema.default("BUSINESS"),
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema.default([]),
  /**
   * Whether the agent takes on work. While it is off, work in progress is finished, a request for new work is refused
   * with 409 `work_disabled`, and a MESSAGE still goes out.
   */
  workEnabled: z.boolean().default(true),
  /**
   * Whether the agent remembers people. While it is off, it uses nothing that it knows of them and learns nothing: what
   * it knew is used again once it is on, and what was said meanwhile is not learned later.
   */
  memoryEnabled: z.boolean().default(true),
  /**
   * Whether a person may connect their own WhatsApp number, by asking the agent in private. While it is off, the agent
   * neither offers nor does it, and a number that is already connected stays connected.
   */
  personalAccountsEnabled: z.boolean().default(false),
  /**
   * Whether a person, or a group, may ask the agent to keep a document or a link and answer from it later, in their own
   * conversations only. While it is off, the agent neither keeps anything nor lists or forgets what it kept. An agent
   * with a `mediaStorage` of its own keeps links, and not files.
   */
  keptDocuments: z.boolean().default(false),
  keptDocumentsLimit: KeptDocumentsLimitSchema.default(50),
  /**
   * Whether a person may ask the agent to use a site that they name, with a sign-in of their own when it needs one. Only
   * they use it. While it is off, the agent neither offers nor does it, and what they gave before stays kept.
   */
  sitesByConversation: z.boolean().default(false),
  /** The Runtime tells a service so with `x-jarvix-agent-access`, only in a private conversation with one of them. */
  agentDataPeople: AgentDataPeopleSchema.default([]),
  /**
   * Whether the Runtime asks for the OKs. While it is off, an action that needs one waits, and is never done without
   * it.
   */
  approvalEnabled: z.boolean().default(true),
  /** Another way to say answers: true is ANYONE, and false, as without any of the two, is NAMED. */
  answersStrangers: z.boolean().optional(),
  answers: AnswersSchema.optional(),
  /** Without them, it never steps aside. */
  teamHours: TeamHoursSchema.optional(),
  /** Without it, the agent only says that it did not find the answer. */
  notFoundPlace: NotFoundPlaceSchema.optional(),
  /** Until it is open, it answers only its team and whoever is part of open work, and takes part in no group. */
  open: z.boolean().optional(),
  answeredPeople: AnsweredPeopleSchema.optional(),
  /** The most of the tenant's own maximum that this agent may cost. Reaching it does here what the tenant's does. */
  spendingLimitUsd: SpendingLimitSchema.optional(),
  spendingLimitPeriod: SpendingLimitPeriodSchema.optional(),
  /** Without it, there is no limit. A reaction that the agent does not answer does not count. Other channels have none. */
  webDailyMessageLimit: WebDailyMessageLimitSchema.optional(),
  capabilities: AgentCapabilitiesSchema.optional(),
  services: ServicesSchema.optional(),
}).refine(saysWhomOnce, saidTwice);
/** An agent as the Runtime reads it, with the defaults filled in. */
export type CreateAgent = z.infer<typeof CreateAgentSchema>;
/** An agent as an app writes it. */
export type CreateAgentInput = z.input<typeof CreateAgentSchema>;

const presentation = PersonalitySchema.shape;

/**
 * Only what changes in an agent. A field that is sent replaces its whole earlier value, except the personality, which
 * changes field by field, and capabilities, which changes by name: each one sent replaces its own entry, and the others
 * stay as they were. Null removes a field: the agent is then as if it had never been said, so appAnswerMinutes goes back
 * to 30, and a null personality removes all of its fields. What the memory already kept stays when
 * memoryExcludedSubjects changes.
 */
export const ChangeAgentSchema = z.strictObject({
  ...agentReference,
  name: NameSchema.optional(),
  contactHours: contactHours.optional(),
  timeZone: TimeZoneSchema.optional(),
  locale: LocaleSchema.optional(),
  /** Turns the agent on or off. While it is in SETUP, both are refused with 409 `agent_in_setup`. */
  status: AgentStatusSchema.exclude(["SETUP"]).optional(),
  /**
   * Takes the agent out of SETUP, to ACTIVE, with the rest of this change. Refused whole with 409 `setup_incomplete`,
   * which names what is missing, while there is no contactHours, timeZone or locale. An agent that already left SETUP
   * stays on or off as it was, and the rest of the change still applies. It never opens the agent.
   */
  leaveSetup: z.literal(true).optional(),
  personality: z.strictObject({
    name: presentation.name.nullable(),
    tone: presentation.tone.nullable(),
    personality: presentation.personality.nullable(),
    disclosesVirtualAssistant: presentation.disclosesVirtualAssistant.nullable(),
    otherSubjects: presentation.otherSubjects.nullable(),
    does: presentation.does.nullable(),
    doesNot: presentation.doesNot.nullable(),
  }).refine((personality) => Object.keys(personality).length > 0, "A change says what changes.").nullable()
    .optional(),
  retentionDays: RetentionDaysSchema.nullable().optional(),
  approvalRequirements: ApprovalRequirementsSchema.nullable().optional(),
  appAnswerMinutes: AnswerMinutesSchema.nullable().optional(),
  maximumActiveContacts: MaximumActiveContactsSchema.nullable().optional(),
  groupsEnabled: z.boolean().nullable().optional(),
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema.nullable().optional(),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.nullable().optional(),
  speaksFor: SpeaksForSchema.nullable().optional(),
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema.nullable().optional(),
  workEnabled: z.boolean().nullable().optional(),
  memoryEnabled: z.boolean().nullable().optional(),
  personalAccountsEnabled: z.boolean().nullable().optional(),
  keptDocuments: z.boolean().nullable().optional(),
  /** A lower one erases nothing: whoever has more keeps it, and keeps nothing new. */
  keptDocumentsLimit: KeptDocumentsLimitSchema.nullable().optional(),
  sitesByConversation: z.boolean().nullable().optional(),
  agentDataPeople: AgentDataPeopleSchema.nullable().optional(),
  approvalEnabled: z.boolean().nullable().optional(),
  answersStrangers: z.boolean().nullable().optional(),
  answers: AnswersSchema.nullable().optional(),
  teamHours: TeamHoursSchema.nullable().optional(),
  notFoundPlace: NotFoundPlaceSchema.nullable().optional(),
  open: z.boolean().nullable().optional(),
  /**
   * The people that are sent take the place of the earlier ones, and null leaves none. Whoever leaves the list and never
   * wrote to the agent is erased, with their name and addresses.
   */
  answeredPeople: AnsweredPeopleSchema.nullable().optional(),
  spendingLimitUsd: SpendingLimitSchema.nullable().optional(),
  /** Without it, a maximum that is sent is TOTAL. */
  spendingLimitPeriod: SpendingLimitPeriodSchema.optional(),
  webDailyMessageLimit: WebDailyMessageLimitSchema.nullable().optional(),
  /** Turning one off is explicit, with enabled false. */
  capabilities: AgentCapabilitiesSchema.optional(),
  services: ServicesSchema.nullable().optional(),
}).refine((change) => Object.keys(change).length > 2, "A change says what changes.").refine(
  saysWhomOnce,
  saidTwice,
);
export type ChangeAgent = z.infer<typeof ChangeAgentSchema>;
