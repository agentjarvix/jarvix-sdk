import { z } from "zod";
import { TenantCapabilitiesSchema } from "./capability-settings.ts";
import { ReceivedPersonReferenceSchema, ReceivedPersonSchema } from "./person.ts";
import {
  ApprovalRequirementsSchema,
  GroupSpeaksBySelfListSchema,
  GroupSpeaksBySelfSchema,
  GroupWorkDecidedBySchema,
  MaximumActiveContactsSchema,
  MemoryExcludedSubjectsSchema,
  PersonalitySchema,
  requiredTenantFields,
  RetentionDaysSchema,
  TeamSchema,
  TenantDataPeopleSchema,
  TenantStatusSchema,
} from "./tenant-settings.ts";
import {
  AnswerMinutesSchema,
  ExternalIdSchema,
  UnknownValueSchema,
  UsdSchema,
  UtcInstantSchema,
} from "./values.ts";

/** A tenant as the Runtime answers it: its settings, with nothing left out. */
export const TenantSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...requiredTenantFields,
  status: TenantStatusSchema,
  /** Null is no limit. */
  monthlySpendingLimitUsd: UsdSchema.nullable(),
  /** Only what the tenant chose for itself. */
  personality: PersonalitySchema,
  /** Null keeps conversations and memories until someone asks to erase them. */
  retentionDays: RetentionDaysSchema.nullable(),
  approvalRequirements: ApprovalRequirementsSchema,
  applicationAnswerMinutes: AnswerMinutesSchema,
  team: TeamSchema,
  /** Absent, as the ones down to answersStrangers, when the Runtime did not say. */
  maximumActiveContacts: MaximumActiveContactsSchema.optional(),
  groupsEnabled: z.boolean().optional(),
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema.optional(),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.optional(),
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema.optional(),
  tenantDataPeople: TenantDataPeopleSchema.optional(),
  approvalEnabled: z.boolean().optional(),
  answersStrangers: z.boolean().optional(),
  capabilities: TenantCapabilitiesSchema,
  createdAt: UtcInstantSchema,
});
export type Tenant = z.infer<typeof TenantSchema>;

export const ReceivedTenantSchema = z.object({
  externalTenantId: z.string(),
  name: z.string(),
  contactHours: z.array(z.object({ weekdays: z.array(z.int()), start: z.string(), end: z.string() })),
  timeZone: z.string(),
  locale: z.string(),
  status: TenantStatusSchema.or(UnknownValueSchema),
  monthlySpendingLimitUsd: z.string().nullable(),
  personality: z.object({
    name: z.string().optional(),
    tone: z.string().optional(),
    personality: z.string().optional(),
    disclosesVirtualAssistant: z.boolean().optional(),
    otherSubjects: z.string().optional(),
  }),
  retentionDays: z.int().nullable(),
  approvalRequirements: z.array(z.object({ action: z.string(), approver: ReceivedPersonReferenceSchema })),
  applicationAnswerMinutes: z.int(),
  team: z.array(ReceivedPersonSchema),
  maximumActiveContacts: z.int().optional(),
  groupsEnabled: z.boolean().optional(),
  groupSpeaksBySelf: z.array(GroupSpeaksBySelfSchema.or(UnknownValueSchema)).optional(),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.or(UnknownValueSchema).optional(),
  memoryExcludedSubjects: z.array(z.string()).optional(),
  tenantDataPeople: z.array(ReceivedPersonReferenceSchema).optional(),
  approvalEnabled: z.boolean().optional(),
  answersStrangers: z.boolean().optional(),
  /** The settings come as they are, with whatever a newer capability added. */
  capabilities: z.record(
    z.string(),
    z.object({ enabled: z.boolean(), settings: z.record(z.string(), z.json()).optional() }),
  ),
  createdAt: UtcInstantSchema,
});
export type ReceivedTenant = z.infer<typeof ReceivedTenantSchema>;
