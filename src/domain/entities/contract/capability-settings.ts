import { z } from "zod";
import { CapabilitySettingsSchema } from "./bounded-json.ts";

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

/** What a tenant turned on or off, by the name of the capability. */
export const TenantCapabilitiesSchema = z.record(z.string(), TenantCapabilitySchema)
  .refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type TenantCapabilities = z.infer<typeof TenantCapabilitiesSchema>;
