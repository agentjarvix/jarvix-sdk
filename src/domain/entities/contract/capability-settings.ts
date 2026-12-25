import { z } from "zod";
import { CapabilitySettingsSchema } from "./bounded-json.ts";
import { TextSchema } from "./values.ts";

/** The pace of insistence. What neither the request nor the tenant sets, the Runtime decides from the case. */
export const FollowUpSettingsSchema = z.strictObject({
  intervalMinutes: z.int().positive().optional(),
  maximumAttempts: z.int().positive().optional(),
});
export type FollowUpSettings = z.infer<typeof FollowUpSettingsSchema>;

/** How far the Runtime may go, in plain words, such as "Up to BRL 300, on weekdays". */
export const NegotiationSettingsSchema = z.strictObject({ limits: TextSchema.optional() });
export type NegotiationSettings = z.infer<typeof NegotiationSettingsSchema>;

/** At most this many capabilities, each with a name of a sensible size. */
function hasSensibleNames(byName: Readonly<Record<string, unknown>>): boolean
{
  const names = Object.keys(byName);
  return names.length <= 100 && names.every((name) => name.trim() !== "" && name.length <= 200);
}

/** The settings of each capability, by its name. */
export const SettingsByCapabilitySchema = z.object({
  "follow-up": FollowUpSettingsSchema.optional(),
  negotiation: NegotiationSettingsSchema.optional(),
}).catchall(CapabilitySettingsSchema).refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type SettingsByCapability = z.infer<typeof SettingsByCapabilitySchema>;

export const TenantCapabilitySchema = z.strictObject({
  enabled: z.boolean(),
  settings: CapabilitySettingsSchema.optional(),
});
export type TenantCapability = z.infer<typeof TenantCapabilitySchema>;

/** What a tenant turned on or off, by the name of the capability. */
export const TenantCapabilitiesSchema = z.object({
  "follow-up": z.strictObject({ enabled: z.boolean(), settings: FollowUpSettingsSchema.optional() })
    .optional(),
  negotiation: z.strictObject({ enabled: z.boolean(), settings: NegotiationSettingsSchema.optional() })
    .optional(),
}).catchall(TenantCapabilitySchema).refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type TenantCapabilities = z.infer<typeof TenantCapabilitiesSchema>;
