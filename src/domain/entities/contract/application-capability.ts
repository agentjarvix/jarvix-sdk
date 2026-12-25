import { z } from "zod";
import { ShortTextSchema, UtcInstantSchema } from "./values.ts";

/** The key of the Runtime's own part in the `extensions` of a `plugin.json`. */
export const runtimeExtensionKey = "com.agentjarvix";

const maximumInstructionBytes = 64 * 1024;

/** The name of a capability or of one of its instructions, as in an Agent Plugins package. */
export const CapabilityNameSchema = z.string().regex(/^[a-z0-9][a-z0-9.-]{0,99}$/u);

/** The conversations it takes part in: private ones, groups or both. */
const MessageWakeSchema = z.strictObject({
  on: z.literal("MESSAGE"),
  scope: z.enum(["PRIVATE", "GROUP", "ANY"]),
});

/** It has no code, settings, models, access or costs of its own, so any of them is an unknown field. */
const ApplicationExtensionSchema = z.strictObject({
  kind: z.literal("APPLICATION"),
  wakes: z.array(MessageWakeSchema).min(1).max(2),
});

/** The `plugin.json` of a capability that an application registers for its own tenants, made only of instructions. */
export const ApplicationCapabilityManifestSchema = z.strictObject({
  name: CapabilityNameSchema,
  version: z.string().max(100).regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u),
  description: ShortTextSchema,
  extensions: z.strictObject({ [runtimeExtensionKey]: ApplicationExtensionSchema }),
});
export type ApplicationCapabilityManifest = z.infer<typeof ApplicationCapabilityManifestSchema>;

/**
 * What the agent is doing: answering a conversation, working on a request, writing a message of its own, or taking
 * note of something in a group, in silence.
 */
export const InstructionRunSchema = z.enum(["CONVERSATION", "WORK", "COMPOSITION", "CAPTURE"]);
export type InstructionRun = z.infer<typeof InstructionRunSchema>;

/**
 * The runs that receive an instruction or an action of the application. When absent, every one but CAPTURE, which only
 * gets what names it.
 */
export const RunsSchema = z.array(InstructionRunSchema).min(1).max(4)
  .default(["CONVERSATION", "WORK", "COMPOSITION"]);

export const CapabilityInstructionSchema = z.strictObject({
  /** The text of `skills/<name>/SKILL.md`. It goes to the agent as it is. */
  text: z.string().regex(/\S/u),
  runs: RunsSchema,
});
export type CapabilityInstruction = z.infer<typeof CapabilityInstructionSchema>;

function fitsInstructions(instructions: Readonly<Record<string, CapabilityInstruction>>): boolean
{
  const texts = Object.values(instructions).map(({ text }) => text);
  return new TextEncoder().encode(texts.join("")).length <= maximumInstructionBytes;
}

/** Each instruction by its name, up to 64 KB together. */
export const CapabilityInstructionsSchema = z.record(CapabilityNameSchema, CapabilityInstructionSchema)
  .refine((instructions) => Object.keys(instructions).length > 0, "At least one instruction is needed.")
  .refine((instructions) => Object.keys(instructions).length <= 100, "Too many instructions.")
  .refine(fitsInstructions, "The instructions are too large.");
export type CapabilityInstructions = z.infer<typeof CapabilityInstructionsSchema>;

/** What an application sends to create or replace its capability. */
export const PutApplicationCapabilitySchema = z.strictObject({
  manifest: ApplicationCapabilityManifestSchema,
  instructions: CapabilityInstructionsSchema,
});
export type PutApplicationCapability = z.output<typeof PutApplicationCapabilitySchema>;
export type PutApplicationCapabilityInput = z.input<typeof PutApplicationCapabilitySchema>;

/** The capability as the Runtime answers it. */
export const ApplicationCapabilitySchema = z.strictObject({
  manifest: ApplicationCapabilityManifestSchema,
  instructions: CapabilityInstructionsSchema,
  createdAt: UtcInstantSchema,
});
export type ApplicationCapability = z.infer<typeof ApplicationCapabilitySchema>;

/** The application's own capabilities by name, without their texts. */
export const ApplicationCapabilityListSchema = z.strictObject({
  capabilities: z.array(ApplicationCapabilityManifestSchema),
});
export type ApplicationCapabilityList = z.infer<typeof ApplicationCapabilityListSchema>;

const ReceivedManifestSchema = z.object({
  name: z.string(),
  version: z.string(),
  description: z.string(),
  extensions: z.object({
    [runtimeExtensionKey]: z.object({
      kind: z.string(),
      wakes: z.array(z.object({ on: z.string(), scope: z.string() })),
    }),
  }),
});

export const ReceivedApplicationCapabilitySchema = z.object({
  manifest: ReceivedManifestSchema,
  instructions: z.record(
    z.string(),
    z.object({ text: z.string(), runs: z.array(z.string()).optional() }),
  ),
  createdAt: UtcInstantSchema,
});
export type ReceivedApplicationCapability = z.infer<typeof ReceivedApplicationCapabilitySchema>;

export const ReceivedApplicationCapabilityListSchema = z.object({
  capabilities: z.array(ReceivedManifestSchema),
});
export type ReceivedApplicationCapabilityList = z.infer<typeof ReceivedApplicationCapabilityListSchema>;
