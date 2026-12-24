import type { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";

/** Where Envoy's base puts the application and the tenant of a run. */
export const runTenantKey = "envoy.run.tenant";

const RunTenantSchema = z.strictObject({ applicationId: z.uuidv7(), tenantId: z.uuidv7() }).readonly();
export type RunTenant = z.infer<typeof RunTenantSchema>;

/** The application and the tenant a run acts for; a run without them is refused. */
export function runTenant(requestContext: RequestContext): RunTenant
{
  const value: unknown = requestContext.get(runTenantKey);
  if (value === undefined) throw new Error("The run names no tenant");
  return RunTenantSchema.parse(value);
}

/** Where Envoy's base puts the person a run acts as; the resolver writes it from the run. */
export const runPersonKey = "envoy.run.person";
const RunPersonSchema = z.uuidv7().nullable();

/** Who is speaking, or for whom the work is; null for nobody identified. PostgreSQL shows only what they may see. */
export function runPerson(requestContext: RequestContext): string | null
{
  const value: unknown = requestContext.get(runPersonKey);
  if (value === undefined) throw new Error("The run does not say whom it acts for");
  return RunPersonSchema.parse(value);
}
