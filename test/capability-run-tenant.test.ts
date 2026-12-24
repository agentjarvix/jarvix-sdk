import { RequestContext } from "@mastra/core/request-context";
import { expect, test } from "vitest";
import { runTenant, runTenantKey } from "../src/application/capability/index.ts";

const applicationId = "019b0000-0000-7000-8000-000000000001";
const tenantId = "019b0000-0000-7000-8000-000000000002";

test("a call acts for the application and the tenant of its run", () =>
{
  const requestContext = new RequestContext();
  requestContext.set(runTenantKey, { applicationId, tenantId });
  expect(runTenant(requestContext)).toEqual({ applicationId, tenantId });
});

test("a call without a tenant is refused", () =>
{
  const requestContext = new RequestContext();
  expect(() => runTenant(requestContext)).toThrow("names no tenant");
  requestContext.set(runTenantKey, { applicationId });
  expect(() => runTenant(requestContext)).toThrow("tenantId");
});
