import { z } from "zod";
import { AgentStatusSchema, SpendingLimitPeriodSchema, SpendingLimitSchema } from "./agent-settings.ts";
import { ExternalIdSchema, NameSchema } from "./values.ts";

/**
 * A platform: a product with customers of its own. Its key never changes, and it is what an operator names the platform
 * with, in the header `x-jarvix-platform` and written as encodeURIComponent does. An operator is a client that whoever
 * runs the Runtime lets act on every platform. Any other client acts on its own, and naming another one is refused with
 * 403 `another_platform`.
 */
export const NamedPlatformSchema = z.strictObject({ key: z.string().min(1), name: NameSchema });
export type NamedPlatform = z.infer<typeof NamedPlatformSchema>;

export const ReceivedNamedPlatformSchema = z.object({ key: z.string(), name: z.string() });
export type ReceivedNamedPlatform = z.infer<typeof ReceivedNamedPlatformSchema>;

/** Every platform, by name. Only an operator reads it: any other client gets 403 `only_operator`. */
export const PlatformListSchema = z.strictObject({ platforms: z.array(NamedPlatformSchema) });
export type PlatformList = z.infer<typeof PlatformListSchema>;

export const ReceivedPlatformListSchema = z.object({ platforms: z.array(ReceivedNamedPlatformSchema) });
export type ReceivedPlatformList = z.infer<typeof ReceivedPlatformListSchema>;

/** What an operator changes in a tenant. Its owners are the platform's to say. Null removes the maximum. */
export const OperatorChangeTenantSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema.optional(),
  spendingLimitUsd: SpendingLimitSchema.nullable().optional(),
  /** Without it, a maximum that is sent is TOTAL. */
  spendingLimitPeriod: SpendingLimitPeriodSchema.optional(),
}).refine((change) => Object.keys(change).length > 1, "A change says what changes.");
export type OperatorChangeTenant = z.infer<typeof OperatorChangeTenantSchema>;

/**
 * What an operator changes in an agent: it turns it on or off. One in its setup is refused with 409 `agent_in_setup`.
 * The answer is a ListedAgent.
 */
export const OperatorChangeAgentSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  externalAgentId: ExternalIdSchema,
  status: AgentStatusSchema.exclude(["SETUP"]),
});
export type OperatorChangeAgent = z.infer<typeof OperatorChangeAgentSchema>;
