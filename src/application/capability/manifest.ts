import { z } from "zod";

/**
 * The key under which the Runtime's own part of a manifest lives. Agent Plugins keeps vendor data only under
 * `extensions`, with a reverse-domain key, and clients ignore the keys they do not know.
 */
export const runtimeExtensionKey = "com.agentjarvix";

const NameSchema = z.string().regex(/^[a-z0-9][a-z0-9.-]{0,99}$/u);

/** The runs an instruction may name; the same as an application's. */
const RunSchema = z.enum(["CONVERSATION", "WORK", "COMPOSITION", "CAPTURE"]);

/** A JSON Schema 2020-12 of an object, with a default for each field it wants filled. */
const SettingsSchemaSchema = z.looseObject({ type: z.literal("object") });

/**
 * What wakes a capability, besides the model calling one of its tools.
 * - MESSAGE: its instructions and tools join the turns of a conversation of that scope.
 * - APPLICATION_FACT: it reads each fact that the application sends, such as "João's payment is overdue", and may start
 *   work for it.
 * - TIMER: it receives the timers that it set itself, when they are due.
 */
export const CapabilityWakeSchema = z.discriminatedUnion("on", [
  z.strictObject({ on: z.literal("MESSAGE"), scope: z.enum(["PRIVATE", "GROUP", "ANY"]) }),
  z.strictObject({ on: z.literal("APPLICATION_FACT") }),
  z.strictObject({ on: z.literal("TIMER") }),
]);
export type CapabilityWake = z.infer<typeof CapabilityWakeSchema>;

/**
 * What a capability may reach through the Runtime. A core capability declares it too, so that every capability reads
 * the same way, but only a community capability is held to it: the operator approves it when installing.
 */
export const CapabilityAccessSchema = z.discriminatedUnion("kind", [
  /** The conversation's history, beyond the turn it was called in. */
  z.strictObject({ kind: z.literal("READ_CONVERSATION") }),
  /** What the Runtime remembers of the person or group of the conversation. */
  z.strictObject({ kind: z.literal("READ_MEMORY") }),
  /** Calling the application's own tools, by name. */
  z.strictObject({ kind: z.literal("CALL_APPLICATION"), tools: z.array(NameSchema).min(1).readonly() }),
  /** Calling these hosts over HTTPS; the Runtime makes the call on its behalf. */
  z.strictObject({
    kind: z.literal("NETWORK"),
    hosts: z.array(z.string().min(1).max(253)).min(1).readonly(),
  }),
]);
export type CapabilityAccess = z.infer<typeof CapabilityAccessSchema>;

/** A cost of its own, beyond the models it uses through the Runtime's aliases, which the Runtime meters by itself. */
export const CapabilityCostSchema = z.strictObject({
  /** What is counted, such as SEARCH. */
  unit: z.string().regex(/^[A-Z][A-Z0-9_]{0,49}$/u),
  /** US dollars per unit, as decimal text. */
  usd: z.string().regex(/^\d{1,6}(?:\.\d{1,6})?$/u),
  description: z.string().min(1).max(500),
});
export type CapabilityCost = z.infer<typeof CapabilityCostSchema>;

/** The Runtime's part of a manifest, the same for a core and a community capability. */
export const RuntimeExtensionSchema = z.strictObject({
  /** CORE runs in the Runtime's process; COMMUNITY runs in a separate process that the Runtime starts and stops. */
  kind: z.enum(["CORE", "COMMUNITY"]),
  /** The module, relative to the package, whose default export is the capability. Absent: instructions only. */
  entry: z.string().min(1).optional(),
  /**
   * Its tool opens works of its own, as Delegated Conversations does. Its WORK instructions then reach only the works
   * it opened, and the application's never reach those. Any other capability joins every work, unless
   * `joinsOpenedWork` says otherwise.
   */
  opensWork: z.boolean().default(false),
  /**
   * False keeps it out of the works that another capability opened: there, it brings no instructions, tools or
   * context. Follow-up says so, because a delegated conversation tells the person once and does not insist.
   */
  joinsOpenedWork: z.boolean().default(true),
  /**
   * While it is on, the Runtime may close an offer with an OK from before it, once it checked that the offer is within
   * the limits of that OK, as Negotiation does. Without it, the person is always shown the exact offer.
   */
  closesWithinLimits: z.boolean().default(false),
  /** Filled by the application, then by the tenant, then by each request, field by field. */
  settings: SettingsSchemaSchema.optional(),
  wakes: z.array(CapabilityWakeSchema).max(10).readonly().default([]),
  /** Capabilities turned on with this one; none of them can be turned off while this one is on. */
  requires: z.array(NameSchema).max(20).readonly().default([]),
  /**
   * The runs that receive each `skills/<name>/SKILL.md`, by its name. One not named here goes to every run but
   * CAPTURE, as an application's does.
   */
  runs: z.record(NameSchema, z.array(RunSchema).min(1).readonly()).readonly().default({}),
  /** The model aliases it uses, such as decision; the application fills each one. */
  modelAliases: z.array(NameSchema).max(10).readonly().default([]),
  access: z.array(CapabilityAccessSchema).max(20).readonly().default([]),
  costs: z.array(CapabilityCostSchema).max(10).readonly().default([]),
});
export type RuntimeExtension = z.infer<typeof RuntimeExtensionSchema>;

/**
 * `plugin.json` of an Agent Plugins 1.1.0 package. Instructions are `skills/<name>/SKILL.md`; an application's own
 * capability brings its tools in `mcp.json` instead of an entry module.
 */
export const CapabilityManifestSchema = z.looseObject({
  name: NameSchema,
  version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u),
  description: z.string().min(1).max(1_000),
  author: z.unknown().optional(),
  license: z.string().optional(),
  homepage: z.string().optional(),
  repository: z.unknown().optional(),
  extensions: z.looseObject({ [runtimeExtensionKey]: RuntimeExtensionSchema }),
});
export type CapabilityManifest = z.infer<typeof CapabilityManifestSchema>;
