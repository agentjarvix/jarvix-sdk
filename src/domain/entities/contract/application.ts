import { z } from "zod";
import { ApplicationCapabilityChoicesSchema } from "./capability-settings.ts";
import {
  AnswersSchema,
  ApprovalRequirementsSchema,
  GroupSpeaksBySelfListSchema,
  GroupWorkDecidedBySchema,
  MaximumActiveContactsSchema,
  MemoryExcludedSubjectsSchema,
  NotFoundPlaceSchema,
  PersonalitySchema,
  requiredTenantFields,
  RetentionDaysSchema,
  TeamHoursSchema,
  TenantStatusSchema,
} from "./tenant-settings.ts";
import {
  AnswerMinutesSchema,
  ExternalIdSchema,
  NameSchema,
  UnknownValueSchema,
  UtcInstantSchema,
} from "./values.ts";

/**
 * The header by which an application acts for an agent that it created: it takes the agent's externalApplicationId, and
 * the call then sees and changes only that agent.
 */
export const applicationHeader = "x-jarvix-application";

const { contactHours, locale, timeZone } = requiredTenantFields;

/**
 * The general setup of an agent that was created through the API. Its tenant has the same values, and a change reaches
 * it at once. What belongs to one tenant, such as its name, its team and its numbers, stays on the tenant.
 */
export const ApplicationSettingsSchema = z.strictObject({
  contactHours,
  timeZone,
  locale,
  retentionDays: RetentionDaysSchema,
  approvalRequirements: ApprovalRequirementsSchema,
  approvalEnabled: z.boolean(),
  applicationAnswerMinutes: AnswerMinutesSchema,
  maximumActiveContacts: MaximumActiveContactsSchema,
  groupsEnabled: z.boolean(),
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema,
  groupWorkDecidedBy: GroupWorkDecidedBySchema,
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema,
  workEnabled: z.boolean(),
  memoryEnabled: z.boolean(),
  answers: AnswersSchema,
  teamHours: TeamHoursSchema,
  notFoundPlace: NotFoundPlaceSchema,
  open: z.boolean(),
  capabilities: ApplicationCapabilityChoicesSchema,
  /** The services that it uses, by name, among those that its creator may give to its agents. */
  services: z.array(NameSchema).refine(
    (names) => new Set(names).size === names.length,
    "A service is listed once.",
  ),
}).partial();
export type ApplicationSettings = z.infer<typeof ApplicationSettingsSchema>;

/** Creates an agent. The caller is its creator, and only the creator sees it and acts for it. */
export const CreateApplicationSchema = z.strictObject({
  /** The creator's own identifier for it, sent in X-Jarvix-Application to act for it. */
  externalApplicationId: ExternalIdSchema,
  name: NameSchema,
  personality: PersonalitySchema.optional(),
});
export type CreateApplication = z.infer<typeof CreateApplicationSchema>;

const general = ApplicationSettingsSchema.shape;
const presentation = PersonalitySchema.shape;

/**
 * Only what changes in an agent. In settings, a field that is sent replaces its whole earlier value, except
 * capabilities, where each one sent replaces its own entry. The personality also changes field by field, unlike a
 * tenant's, which is replaced whole. Null removes a field, as if it had never been said, and a null personality removes
 * all of its fields.
 */
export const ChangeApplicationSchema = z.strictObject({
  externalApplicationId: ExternalIdSchema,
  name: NameSchema.optional(),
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
  settings: z.strictObject({
    contactHours: general.contactHours,
    timeZone: general.timeZone,
    locale: general.locale,
    retentionDays: general.retentionDays.nullable(),
    approvalRequirements: general.approvalRequirements.nullable(),
    approvalEnabled: general.approvalEnabled.nullable(),
    applicationAnswerMinutes: general.applicationAnswerMinutes.nullable(),
    maximumActiveContacts: general.maximumActiveContacts.nullable(),
    groupsEnabled: general.groupsEnabled.nullable(),
    groupSpeaksBySelf: general.groupSpeaksBySelf.nullable(),
    groupWorkDecidedBy: general.groupWorkDecidedBy.nullable(),
    memoryExcludedSubjects: general.memoryExcludedSubjects.nullable(),
    workEnabled: general.workEnabled.nullable(),
    memoryEnabled: general.memoryEnabled.nullable(),
    answers: general.answers.nullable(),
    teamHours: general.teamHours.nullable(),
    notFoundPlace: general.notFoundPlace.nullable(),
    open: general.open.nullable(),
    capabilities: general.capabilities,
    services: general.services.nullable(),
  }).refine((settings) => Object.keys(settings).length > 0, "A change says what changes.").optional(),
}).refine((change) => Object.keys(change).length > 1, "A change says what changes.");
export type ChangeApplication = z.infer<typeof ChangeApplicationSchema>;

/** An agent as the Runtime answers it. In settings, only what its creator chose. */
export const ApplicationSchema = z.strictObject({
  externalApplicationId: ExternalIdSchema,
  name: NameSchema,
  personality: PersonalitySchema,
  settings: ApplicationSettingsSchema,
  createdAt: UtcInstantSchema,
});
export type Application = z.infer<typeof ApplicationSchema>;

export const ReceivedApplicationSchema = z.object({
  externalApplicationId: z.string(),
  name: z.string(),
  personality: z.record(z.string(), z.json()),
  /** They come as they are, with whatever a newer Runtime added. */
  settings: z.record(z.string(), z.json()),
  createdAt: UtcInstantSchema,
});
export type ReceivedApplication = z.infer<typeof ReceivedApplicationSchema>;

/** Reads what several agents are doing, in one call. The caller is their creator. */
export const SummarizeApplicationsSchema = z.strictObject({
  externalApplicationIds: z.array(ExternalIdSchema).min(1).max(50).refine(
    (ids) => new Set(ids).size === ids.length,
    "An agent is listed once.",
  ),
});
export type SummarizeApplications = z.infer<typeof SummarizeApplicationsSchema>;

/** An agent with what its tenant is doing. While it has no tenant, the status is null and there is nothing to count. */
export const ApplicationSummarySchema = z.strictObject({
  application: ApplicationSchema,
  status: TenantStatusSchema.nullable(),
  /** How much work is open, whichever app asked for it. An inactive agent still ends the work that it had begun. */
  workInProgress: z.int().nonnegative(),
  /** The conversations with a message today, in the tenant's time zone, whoever wrote it. */
  activeToday: z.int().nonnegative(),
  hasConversations: z.boolean(),
});
export type ApplicationSummary = z.infer<typeof ApplicationSummarySchema>;

/** The answer to SummarizeApplications, in the order asked. An agent that the caller did not create is left out. */
export const ApplicationSummariesSchema = z.strictObject({ summaries: z.array(ApplicationSummarySchema) });
export type ApplicationSummaries = z.infer<typeof ApplicationSummariesSchema>;

export const ReceivedApplicationSummarySchema = z.object({
  application: ReceivedApplicationSchema,
  status: TenantStatusSchema.or(UnknownValueSchema).nullable(),
  workInProgress: z.int(),
  activeToday: z.int(),
  hasConversations: z.boolean(),
});
export type ReceivedApplicationSummary = z.infer<typeof ReceivedApplicationSummarySchema>;

export const ReceivedApplicationSummariesSchema = z.object({
  summaries: z.array(ReceivedApplicationSummarySchema),
});
export type ReceivedApplicationSummaries = z.infer<typeof ReceivedApplicationSummariesSchema>;
