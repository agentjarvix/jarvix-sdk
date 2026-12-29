import { z } from "zod";
import { TenantCapabilitiesSchema } from "./capability-settings.ts";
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
} from "./tenant-settings.ts";
import { AnswerMinutesSchema, ExternalIdSchema, NameSchema, UtcInstantSchema } from "./values.ts";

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
  capabilities: TenantCapabilitiesSchema,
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

/**
 * Only what changes in an agent. In settings, a field that is sent replaces its whole earlier value, except
 * capabilities, where each one sent replaces its own entry. Null removes a field, as if it had never been said.
 */
export const ChangeApplicationSchema = z.strictObject({
  externalApplicationId: ExternalIdSchema,
  name: NameSchema.optional(),
  personality: PersonalitySchema.nullable().optional(),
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
