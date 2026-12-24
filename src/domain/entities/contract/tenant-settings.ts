import { z } from "zod";
import { TenantCapabilitiesSchema } from "./capability-settings.ts";
import { hasDistinctPeople, PersonReferenceSchema, PersonSchema } from "./person.ts";
import {
  AnswerMinutesSchema,
  ExternalIdSchema,
  LocaleSchema,
  NameSchema,
  ShortTextSchema,
  TimeZoneSchema,
  UsdSchema,
} from "./values.ts";

/** A period of the week in the tenant's time zone; weekdays go from 1, Monday, to 7, Sunday. */
export const ContactHoursSchema = z.strictObject({
  weekdays: z.array(z.int().min(1).max(7)).min(1).max(7),
  start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u),
  end: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/u),
}).refine((hours) => hours.start < hours.end, { path: ["end"], error: "The hours end after they start." });
export type ContactHours = z.infer<typeof ContactHoursSchema>;

/** How the agent presents itself and speaks. A field left out follows the application, and then the neutral default. */
export const PersonalitySchema = z.strictObject({
  name: NameSchema.optional(),
  tone: ShortTextSchema.optional(),
  personality: ShortTextSchema.optional(),
  /** Whether it says that it is a virtual assistant. */
  disclosesVirtualAssistant: z.boolean().optional(),
  /** What it does with a subject outside its work. */
  otherSubjects: ShortTextSchema.optional(),
});
export type Personality = z.infer<typeof PersonalitySchema>;

/** An action that needs an OK in this tenant, even when the application leaves it free. */
export const ApprovalRequirementSchema = z.strictObject({
  action: NameSchema,
  /** Who gives the OK. */
  approver: PersonReferenceSchema,
});
export type ApprovalRequirement = z.infer<typeof ApprovalRequirementSchema>;

/** Everything an application says about one of its tenants. */
export const TenantSettingsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema,
  /** When Envoy may write first. */
  contactHours: z.array(ContactHoursSchema).min(1).max(50),
  timeZone: TimeZoneSchema,
  locale: LocaleSchema,
  /** Without one, there is no limit. */
  monthlySpendingLimitUsd: UsdSchema.optional(),
  personality: PersonalitySchema.optional(),
  /** Without it, conversations and memories are kept until someone asks to erase them. */
  retentionDays: z.int().positive().optional(),
  approvalRequirements: z.array(ApprovalRequirementSchema).max(50).optional(),
  applicationAnswerMinutes: AnswerMinutesSchema.default(30),
  /** Whom Envoy asks, in this order, when the application does not answer or nobody else can give an OK. */
  team: z.array(PersonSchema).max(50).refine(hasDistinctPeople, "A person is listed once.").optional(),
  capabilities: TenantCapabilitiesSchema.optional(),
});
/** The settings as Envoy reads them, with the defaults filled in. */
export type TenantSettings = z.infer<typeof TenantSettingsSchema>;
/** The settings as an application writes them. */
export type TenantSettingsInput = z.input<typeof TenantSettingsSchema>;
