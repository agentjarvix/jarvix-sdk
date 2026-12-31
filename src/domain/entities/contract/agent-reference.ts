import { ExternalIdSchema } from "./values.ts";

/** Which agent a call is about: a tenant has one or more, and each has its own people, conversations and number. */
export const agentReference = { externalTenantId: ExternalIdSchema, externalAgentId: ExternalIdSchema };
