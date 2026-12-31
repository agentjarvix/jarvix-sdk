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

export const AgentCapabilitySchema = z.strictObject({
  enabled: z.boolean(),
  settings: CapabilitySettingsSchema.optional(),
  /**
   * How the customer wants the agent to use the capability, in their own words. It guides the model and only narrows:
   * what the settings do not allow stays so. A change that leaves it out keeps it, whether it turns the capability on
   * or off, unlike the settings, which turning it on without them clears. Only null removes it. One that is too long is
   * refused, never shortened.
   */
  rule: ShortTextSchema.nullable().optional(),
});
export type AgentCapability = z.infer<typeof AgentCapabilitySchema>;

/** What an agent has turned on or off, by the name of the capability. */
export const AgentCapabilitiesSchema = z.record(z.string(), AgentCapabilitySchema)
  .refine(hasSensibleNames, "Too many capabilities, or an invalid name.");
export type AgentCapabilities = z.infer<typeof AgentCapabilitiesSchema>;

/** An installed capability as it applies to an agent. */
export const InstalledCapabilitySchema = z.strictObject({
  name: NameSchema,
  /** Whether it takes part in work, so it does nothing new while the agent takes on none. */
  needsWork: z.boolean(),
  /** What the agent has, also while it takes on no work. */
  enabled: z.boolean(),
  /** The customer's rule for it, null when there is none. */
  rule: ShortTextSchema.nullable(),
  /**
   * The settings that a run of the agent really uses, field by field: what the capability declares by default, then
   * what the platform set, then what the agent has. A request may still change them for its own work.
   */
  appliedSettings: z.record(z.string(), z.json()).optional(),
});
export type InstalledCapability = z.infer<typeof InstalledCapabilitySchema>;

/** The installed capabilities that the platform lets its agents use, by name. */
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
    /** Absent when the Runtime is one that does not send them yet. */
    appliedSettings: z.record(z.string(), z.json()).optional(),
  })),
});
export type ReceivedInstalledCapabilityList = z.infer<typeof ReceivedInstalledCapabilityListSchema>;
