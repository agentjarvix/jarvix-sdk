import { z } from "zod";
import { TenantCapabilitiesSchema } from "./capability-settings.ts";
import {
  AddressSchema,
  ReceivedAddressSchema,
  ReceivedPersonReferenceSchema,
  ReceivedPersonSchema,
} from "./person.ts";
import {
  AnsweredNumbersSchema,
  AnswersSchema,
  ApprovalRequirementsSchema,
  GroupSpeaksBySelfListSchema,
  GroupSpeaksBySelfSchema,
  GroupWorkDecidedBySchema,
  MaximumActiveContactsSchema,
  MemoryExcludedSubjectsSchema,
  NotFoundPlaceSchema,
  PersonalitySchema,
  requiredTenantFields,
  RetentionDaysSchema,
  TeamHoursSchema,
  TeamSchema,
  TenantDataPeopleSchema,
  TenantStatusSchema,
} from "./tenant-settings.ts";
import {
  AnswerMinutesSchema,
  CursorSchema,
  ExternalIdSchema,
  NameSchema,
  UnknownValueSchema,
  UtcInstantSchema,
} from "./values.ts";

/** A tenant as the Runtime answers it: its settings, with nothing left out. */
export const TenantSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...requiredTenantFields,
  status: TenantStatusSchema,
  /** Only what the tenant chose for itself. */
  personality: PersonalitySchema,
  /** Null keeps conversations and memories until someone asks to erase them. */
  retentionDays: RetentionDaysSchema.nullable(),
  approvalRequirements: ApprovalRequirementsSchema,
  applicationAnswerMinutes: AnswerMinutesSchema,
  team: TeamSchema,
  /** Absent, as the ones down to lastUnknownNumber, when the Runtime did not say. */
  maximumActiveContacts: MaximumActiveContactsSchema.optional(),
  groupsEnabled: z.boolean().optional(),
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema.optional(),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.optional(),
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema.optional(),
  workEnabled: z.boolean().optional(),
  memoryEnabled: z.boolean().optional(),
  /** How much work is open now, of every app: what is left to finish when work is turned off. */
  workInProgress: z.int().nonnegative().optional(),
  tenantDataPeople: TenantDataPeopleSchema.optional(),
  approvalEnabled: z.boolean().optional(),
  answersStrangers: z.boolean().optional(),
  answers: AnswersSchema.optional(),
  /** Null when it never steps aside. */
  teamHours: TeamHoursSchema.nullable().optional(),
  /** Null when the agent only says that it did not find the answer. */
  notFoundPlace: NotFoundPlaceSchema.nullable().optional(),
  open: z.boolean().optional(),
  answeredNumbers: AnsweredNumbersSchema.optional(),
  /** Whether somebody who would have had an answer wrote since the agent was last turned off. */
  wroteWhileOff: z.boolean().optional(),
  /** When it was last turned on again; null when it never was. */
  onAt: UtcInstantSchema.nullable().optional(),
  /** While the tenant has no team and is not open, the last number that wrote to it. Never what it wrote. */
  lastUnknownNumber: z.strictObject({ address: AddressSchema, wroteAt: UtcInstantSchema }).nullable()
    .optional(),
  capabilities: TenantCapabilitiesSchema,
  createdAt: UtcInstantSchema,
});
export type Tenant = z.infer<typeof TenantSchema>;

const ReceivedContactHoursSchema = z.object({
  weekdays: z.array(z.int()),
  start: z.string(),
  end: z.string(),
});

export const ReceivedTenantSchema = z.object({
  externalTenantId: z.string(),
  name: z.string(),
  contactHours: z.array(ReceivedContactHoursSchema),
  timeZone: z.string(),
  locale: z.string(),
  status: TenantStatusSchema.or(UnknownValueSchema),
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
  applicationAnswerMinutes: z.int(),
  team: z.array(ReceivedPersonSchema),
  maximumActiveContacts: z.int().optional(),
  groupsEnabled: z.boolean().optional(),
  groupSpeaksBySelf: z.array(GroupSpeaksBySelfSchema.or(UnknownValueSchema)).optional(),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.or(UnknownValueSchema).optional(),
  memoryExcludedSubjects: z.array(z.string()).optional(),
  workEnabled: z.boolean().optional(),
  memoryEnabled: z.boolean().optional(),
  workInProgress: z.int().optional(),
  tenantDataPeople: z.array(ReceivedPersonReferenceSchema).optional(),
  approvalEnabled: z.boolean().optional(),
  answersStrangers: z.boolean().optional(),
  answers: AnswersSchema.or(UnknownValueSchema).optional(),
  teamHours: z.array(ReceivedContactHoursSchema).nullable().optional(),
  notFoundPlace: z.object({
    kind: z.enum(["LINK", "PHONE", "TEAM"]).or(UnknownValueSchema),
    number: z.string().optional(),
    url: z.string().optional(),
  }).nullable().optional(),
  open: z.boolean().optional(),
  answeredNumbers: z.array(ReceivedAddressSchema).optional(),
  wroteWhileOff: z.boolean().optional(),
  onAt: UtcInstantSchema.nullable().optional(),
  lastUnknownNumber: z.object({ address: ReceivedAddressSchema, wroteAt: UtcInstantSchema }).nullable()
    .optional(),
  /** The settings come as they are, with whatever a newer capability added. */
  capabilities: z.record(
    z.string(),
    z.object({ enabled: z.boolean(), settings: z.record(z.string(), z.json()).optional() }),
  ),
  createdAt: UtcInstantSchema,
});
export type ReceivedTenant = z.infer<typeof ReceivedTenantSchema>;

/** The tenants of the application, in pages. */
export const ListTenantsSchema = z.strictObject({ after: CursorSchema.optional() });
export type ListTenants = z.infer<typeof ListTenantsSchema>;

/** The answer to ListTenants. A null cursor ends the list. */
export const TenantPageSchema = z.strictObject({
  tenants: z.array(z.strictObject({
    externalTenantId: ExternalIdSchema,
    name: NameSchema,
    status: TenantStatusSchema,
  })),
  next: CursorSchema.nullable(),
});
export type TenantPage = z.infer<typeof TenantPageSchema>;

export const ReceivedTenantPageSchema = z.object({
  tenants: z.array(z.object({
    externalTenantId: z.string(),
    name: z.string(),
    status: TenantStatusSchema.or(UnknownValueSchema),
  })),
  next: CursorSchema.nullable(),
});
export type ReceivedTenantPage = z.infer<typeof ReceivedTenantPageSchema>;
