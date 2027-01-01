import { z } from "zod";
import { agentReference } from "./agent-reference.ts";
import {
  AgentDataPeopleSchema,
  AgentStatusSchema,
  AnswersSchema,
  ApprovalRequirementsSchema,
  ContactHoursSchema,
  GroupSpeaksBySelfListSchema,
  GroupSpeaksBySelfSchema,
  GroupWorkDecidedBySchema,
  KeptDocumentsLimitSchema,
  MaximumActiveContactsSchema,
  MemoryExcludedSubjectsSchema,
  NotFoundPlaceSchema,
  PersonalitySchema,
  RetentionDaysSchema,
  SpeaksForSchema,
  SpendingLimitPeriodSchema,
  SpendingLimitSchema,
  TeamHoursSchema,
  WebDailyMessageLimitSchema,
} from "./agent-settings.ts";
import { AgentCapabilitiesSchema } from "./capability-settings.ts";
import { AddressSchema, ReceivedAddressSchema, ReceivedPersonReferenceSchema } from "./person.ts";
import {
  AnswerMinutesSchema,
  CursorSchema,
  ExternalIdSchema,
  LocaleSchema,
  NameSchema,
  TimeZoneSchema,
  UnknownValueSchema,
  UtcInstantSchema,
} from "./values.ts";

/** Someone on the agent's list of people whom it answers, with every address of theirs that it knows. */
export const AnsweredPersonSchema = z.strictObject({
  personId: z.uuidv7(),
  /** Null when the app gave none, such as for someone whose telephone was pasted. */
  externalPersonId: z.string().nullable(),
  name: z.string().nullable(),
  /** A WhatsApp number comes in international format. Empty when none is known yet. */
  addresses: z.array(AddressSchema),
});
export type AnsweredPerson = z.infer<typeof AnsweredPersonSchema>;

export const ReceivedAnsweredPersonSchema = z.object({
  personId: z.uuidv7(),
  externalPersonId: z.string().nullable(),
  name: z.string().nullable(),
  addresses: z.array(ReceivedAddressSchema),
});
export type ReceivedAnsweredPerson = z.infer<typeof ReceivedAnsweredPersonSchema>;

/** An agent as the Runtime answers it: its settings, with nothing left out. */
export const AgentSchema = z.strictObject({
  ...agentReference,
  name: NameSchema,
  status: AgentStatusSchema,
  /** Null, as the time zone and the language, only while it is in SETUP and nobody said it. */
  contactHours: z.array(ContactHoursSchema).nullable(),
  timeZone: TimeZoneSchema.nullable(),
  locale: LocaleSchema.nullable(),
  personality: PersonalitySchema,
  /** Null keeps conversations and memories until someone asks to erase them. */
  retentionDays: RetentionDaysSchema.nullable(),
  approvalRequirements: ApprovalRequirementsSchema,
  appAnswerMinutes: AnswerMinutesSchema,
  maximumActiveContacts: MaximumActiveContactsSchema,
  groupsEnabled: z.boolean(),
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema,
  groupWorkDecidedBy: GroupWorkDecidedBySchema,
  /** On whose behalf it writes to someone else when a person asks it to. */
  speaksFor: SpeaksForSchema,
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema,
  workEnabled: z.boolean(),
  memoryEnabled: z.boolean(),
  /** Whether a person may connect their own WhatsApp number. */
  personalAccountsEnabled: z.boolean(),
  /** Whether a person, or a group, may ask it to keep a document or a link; only a link while `mediaStorage` is its own. */
  keptDocuments: z.boolean(),
  keptDocumentsLimit: KeptDocumentsLimitSchema,
  /** Whether a person may ask it to use a site that they name. */
  sitesByConversation: z.boolean(),
  /** How much work is open now, of every app: what is left to finish when work is turned off. */
  workInProgress: z.int().nonnegative(),
  agentDataPeople: AgentDataPeopleSchema,
  approvalEnabled: z.boolean(),
  answersStrangers: z.boolean(),
  answers: AnswersSchema,
  /** Null when it never steps aside. */
  teamHours: TeamHoursSchema.nullable(),
  /** Null when the agent only says that it did not find the answer. */
  notFoundPlace: NotFoundPlaceSchema.nullable(),
  open: z.boolean(),
  answeredPeople: z.array(AnsweredPersonSchema),
  /** Whether somebody who would have had an answer wrote since the agent was last turned off. */
  wroteWhileOff: z.boolean(),
  /** When it was last turned on again; null when it never was. */
  onAt: UtcInstantSchema.nullable(),
  /** Every owner of the tenant, on the team's list or not, in the order of Tenant. */
  owners: z.array(z.strictObject({
    externalPersonId: ExternalIdSchema,
    /** When they first wrote to this agent; null while they did not. Until then, it sends nothing to their number. */
    firstWroteAt: UtcInstantSchema.nullable(),
  })),
  /**
   * While the agent is not open, the last number that wrote to it and is of no owner or helper; null when there is none,
   * and once it is open. Never what it wrote.
   */
  lastUnknownNumber: z.strictObject({ address: AddressSchema, wroteAt: UtcInstantSchema }).nullable(),
  /** Null when it has no maximum of its own. The tenant's holds for all of its agents together. */
  spendingLimitUsd: SpendingLimitSchema.nullable(),
  spendingLimitPeriod: SpendingLimitPeriodSchema,
  /** Null when a person may send any number of messages on the web channel. */
  webDailyMessageLimit: WebDailyMessageLimitSchema.nullable(),
  /**
   * What the models and the machines cost for this agent since its first day, in US dollars, each use at the price it had
   * when it was made. It may be more than the maximum, and erasing a person does not lower it.
   */
  spentUsd: z.number().nonnegative(),
  /** The part of it since the month began, in UTC. */
  spentThisMonthUsd: z.number().nonnegative(),
  capabilities: AgentCapabilitiesSchema,
  /** Null when it uses all those that its platform offers. */
  services: z.array(NameSchema).nullable(),
  createdAt: UtcInstantSchema,
});
export type Agent = z.infer<typeof AgentSchema>;

const ReceivedContactHoursSchema = z.object({
  weekdays: z.array(z.int()),
  start: z.string(),
  end: z.string(),
});

export const ReceivedAgentSchema = z.object({
  externalTenantId: z.string(),
  externalAgentId: z.string(),
  name: z.string(),
  contactHours: z.array(ReceivedContactHoursSchema).nullable(),
  timeZone: z.string().nullable(),
  locale: z.string().nullable(),
  status: AgentStatusSchema.or(UnknownValueSchema),
  personality: z.object({
    name: z.string().optional(),
    tone: z.string().optional(),
    personality: z.string().optional(),
    disclosesVirtualAssistant: z.boolean().optional(),
    otherSubjects: z.string().optional(),
    does: z.string().optional(),
    doesNot: z.string().optional(),
  }),
  retentionDays: z.int().nullable(),
  approvalRequirements: z.array(z.object({ action: z.string(), approver: ReceivedPersonReferenceSchema })),
  appAnswerMinutes: z.int(),
  maximumActiveContacts: z.int(),
  groupsEnabled: z.boolean(),
  groupSpeaksBySelf: z.array(GroupSpeaksBySelfSchema.or(UnknownValueSchema)),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.or(UnknownValueSchema),
  /** Undefined from a Runtime of 0.4.0, which does not say it. */
  speaksFor: SpeaksForSchema.or(UnknownValueSchema).optional(),
  memoryExcludedSubjects: z.array(z.string()),
  workEnabled: z.boolean(),
  memoryEnabled: z.boolean(),
  /** Undefined from a Runtime of 0.4.0, which does not say it. */
  personalAccountsEnabled: z.boolean().optional(),
  /** Both are undefined from a Runtime before 0.7.0, which does not say them. */
  keptDocuments: z.boolean().optional(),
  keptDocumentsLimit: z.int().optional(),
  /** Undefined from a Runtime before 0.8.0, which does not say it. */
  sitesByConversation: z.boolean().optional(),
  workInProgress: z.int(),
  agentDataPeople: z.array(ReceivedPersonReferenceSchema),
  approvalEnabled: z.boolean(),
  answersStrangers: z.boolean(),
  answers: AnswersSchema.or(UnknownValueSchema),
  teamHours: z.array(ReceivedContactHoursSchema).nullable(),
  notFoundPlace: z.object({
    kind: z.enum(["LINK", "PHONE", "TEAM"]).or(UnknownValueSchema),
    number: z.string().optional(),
    url: z.string().optional(),
  }).nullable(),
  open: z.boolean(),
  answeredPeople: z.array(ReceivedAnsweredPersonSchema),
  wroteWhileOff: z.boolean(),
  onAt: UtcInstantSchema.nullable(),
  owners: z.array(z.object({ externalPersonId: z.string(), firstWroteAt: UtcInstantSchema.nullable() })),
  lastUnknownNumber: z.object({ address: ReceivedAddressSchema, wroteAt: UtcInstantSchema }).nullable(),
  spendingLimitUsd: z.number().nullable(),
  /** This and what was spent in the month are undefined from a Runtime of 0.6.0, which does not say them. */
  spendingLimitPeriod: SpendingLimitPeriodSchema.or(UnknownValueSchema).optional(),
  webDailyMessageLimit: z.int().nullable(),
  spentUsd: z.number(),
  spentThisMonthUsd: z.number().optional(),
  /** The settings come as they are, with whatever a newer capability added. */
  capabilities: z.record(
    z.string(),
    z.object({
      enabled: z.boolean(),
      settings: z.record(z.string(), z.json()).optional(),
      rule: z.string().nullable().optional(),
    }),
  ),
  services: z.array(z.string()).nullable(),
  createdAt: UtcInstantSchema,
});
export type ReceivedAgent = z.infer<typeof ReceivedAgentSchema>;

/** The agents of a tenant, in pages. */
export const ListAgentsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  after: CursorSchema.optional(),
});
export type ListAgents = z.infer<typeof ListAgentsSchema>;

/** An agent in a list. It is also all that an operator reads of one, in the answer to OperatorChangeAgent. */
export const ListedAgentSchema = z.strictObject({
  externalAgentId: ExternalIdSchema,
  name: NameSchema,
  status: AgentStatusSchema,
});
export type ListedAgent = z.infer<typeof ListedAgentSchema>;

export const ReceivedListedAgentSchema = z.object({
  externalAgentId: z.string(),
  name: z.string(),
  status: AgentStatusSchema.or(UnknownValueSchema),
});
export type ReceivedListedAgent = z.infer<typeof ReceivedListedAgentSchema>;

/** The answer to ListAgents. A null cursor ends the list. */
export const AgentPageSchema = z.strictObject({
  agents: z.array(ListedAgentSchema),
  next: CursorSchema.nullable(),
});
export type AgentPage = z.infer<typeof AgentPageSchema>;

export const ReceivedAgentPageSchema = z.object({
  agents: z.array(ReceivedListedAgentSchema),
  next: CursorSchema.nullable(),
});
export type ReceivedAgentPage = z.infer<typeof ReceivedAgentPageSchema>;

/** Reads what several agents of one tenant are doing, in one call. */
export const SummarizeAgentsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  externalAgentIds: z.array(ExternalIdSchema).min(1).max(50).refine(
    (ids) => new Set(ids).size === ids.length,
    "An agent is listed once.",
  ),
});
export type SummarizeAgents = z.infer<typeof SummarizeAgentsSchema>;

const activityFields = {
  /** How much work is open, whichever app asked for it. An inactive agent still ends the work that it had begun. */
  workInProgress: z.int().nonnegative(),
  /** The conversations with a message today, in the agent's time zone, whoever wrote it. */
  activeToday: z.int().nonnegative(),
  hasConversations: z.boolean(),
};

export const AgentSummarySchema = z.strictObject({ agent: AgentSchema, ...activityFields });
export type AgentSummary = z.infer<typeof AgentSummarySchema>;

/** The answer to SummarizeAgents, in the order asked. An agent that is not of the tenant is left out. */
export const AgentSummariesSchema = z.strictObject({ summaries: z.array(AgentSummarySchema) });
export type AgentSummaries = z.infer<typeof AgentSummariesSchema>;

export const ReceivedAgentSummarySchema = z.object({
  agent: ReceivedAgentSchema,
  workInProgress: z.int(),
  activeToday: z.int(),
  hasConversations: z.boolean(),
});
export type ReceivedAgentSummary = z.infer<typeof ReceivedAgentSummarySchema>;

export const ReceivedAgentSummariesSchema = z.object({ summaries: z.array(ReceivedAgentSummarySchema) });
export type ReceivedAgentSummaries = z.infer<typeof ReceivedAgentSummariesSchema>;
