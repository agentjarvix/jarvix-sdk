import type { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";

/** Where the Runtime's base puts the platform, the tenant and the agent of a run. */
export const runAgentKey = "runtime.run.agent";

const RunAgentSchema = z.strictObject({
  platformId: z.uuidv7(),
  tenantId: z.uuidv7(),
  agentId: z.uuidv7(),
}).readonly();
export type RunAgent = z.infer<typeof RunAgentSchema>;

/** Which agent a run acts for; a run without them is refused. */
export function runAgent(requestContext: RequestContext): RunAgent
{
  const value: unknown = requestContext.get(runAgentKey);
  if (value === undefined) throw new Error("The run names no agent");
  return RunAgentSchema.parse(value);
}

/** Where the Runtime's base puts the person a run acts as; the resolver writes it from the run. */
export const runPersonKey = "runtime.run.person";
const RunPersonSchema = z.uuidv7().nullable();

/** Who is speaking, or for whom the work is; null for nobody identified. PostgreSQL shows only what they may see. */
export function runPerson(requestContext: RequestContext): string | null
{
  const value: unknown = requestContext.get(runPersonKey);
  if (value === undefined) throw new Error("The run does not say whom it acts for");
  return RunPersonSchema.parse(value);
}
