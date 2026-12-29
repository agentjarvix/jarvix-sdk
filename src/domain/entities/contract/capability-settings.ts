import { z } from "zod";
import { CapabilitySettingsSchema } from "./bounded-json.ts";
import { NameSchema, ShortTextSchema } from "./values.ts";

/** At most this many capabilities, each with a name of a sensible size. */
function hasSensibleNames(byName: Readonly<Record<string, unknown>>): boolean
{
  const names = Object.keys(byName);
  return names.length <= 100 && names.every((name) => name.trim() !== "" && name.length <= 200);
}

/** The settings of each capability, by its name. Its manifest says which ones it accepts, and the Runtime checks them. */
export const SettingsByCapabilitySchema = z.record(z.string(), CapabilitySettingsSchema)
  .refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type SettingsByCapability = z.infer<typeof SettingsByCapabilitySchema>;

export const TenantCapabilitySchema = z.strictObject({
  enabled: z.boolean(),
  settings: CapabilitySettingsSchema.optional(),
});
export type TenantCapability = z.infer<typeof TenantCapabilitySchema>;

/** What a tenant turned on or off, by the name of the capability. It has no rule: an agent's general setup does. */
export const TenantCapabilitiesSchema = z.record(z.string(), TenantCapabilitySchema)
  .refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type TenantCapabilities = z.infer<typeof TenantCapabilitiesSchema>;

export const ApplicationCapabilityChoiceSchema = TenantCapabilitySchema.extend({
  /**
   * How the customer wants the agent to use the capability, in their own words. It guides the model and only narrows:
   * what the settings do not allow stays so. A change that leaves it out keeps it, whether it turns the capability on
   * or off, unlike the settings, which turning it on without them clears. Only null removes it. One that is too long is
   * refused, never shortened.
   */
  rule: ShortTextSchema.nullable().optional(),
});
export type ApplicationCapabilityChoice = z.infer<typeof ApplicationCapabilityChoiceSchema>;

/** What an agent's general setup turns on or off, by the name of the capability. */
export const ApplicationCapabilityChoicesSchema = z.record(z.string(), ApplicationCapabilityChoiceSchema)
  .refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type ApplicationCapabilityChoices = z.infer<typeof ApplicationCapabilityChoicesSchema>;

/** An installed capability as it applies to a tenant. */
export const InstalledCapabilitySchema = z.strictObject({
  name: NameSchema,
  /** Whether it takes part in work, so it does nothing new while the tenant takes on none. */
  needsWork: z.boolean(),
  /** What the tenant chose, also while it takes on no work. */
  enabled: z.boolean(),
  /** The customer's rule for it, from the agent's general setup; null when there is none. */
  rule: ShortTextSchema.nullable(),
});
export type InstalledCapability = z.infer<typeof InstalledCapabilitySchema>;

/** The installed capabilities that the application lets its tenants use, by name. */
export const InstalledCapabilityListSchema = z.strictObject({
  capabilities: z.array(InstalledCapabilitySchema),
});
export type InstalledCapabilityList = z.infer<typeof InstalledCapabilityListSchema>;

export const ReceivedInstalledCapabilityListSchema = z.object({
  capabilities: z.array(z.object({
    name: z.string(),
    needsWork: z.boolean(),
    enabled: z.boolean(),
    rule: z.string().nullable(),
  })),
});
export type ReceivedInstalledCapabilityList = z.infer<typeof ReceivedInstalledCapabilityListSchema>;
