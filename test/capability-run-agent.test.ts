import { RequestContext } from "@mastra/core/request-context";
import { expect, test } from "vitest";
import { runAgent, runAgentKey } from "../src/application/capability/index.ts";

const platformId = "019b0000-0000-7000-8000-000000000001";
const tenantId = "019b0000-0000-7000-8000-000000000002";
const agentId = "019b0000-0000-7000-8000-000000000003";

test("a call acts for the platform, the tenant and the agent of its run", () =>
{
  const requestContext = new RequestContext();
  requestContext.set(runAgentKey, { platformId, tenantId, agentId });
  expect(runAgent(requestContext)).toEqual({ platformId, tenantId, agentId });
});

test("a call without an agent is refused", () =>
{
  const requestContext = new RequestContext();
  expect(() => runAgent(requestContext)).toThrow("names no agent");
  requestContext.set(runAgentKey, { platformId, tenantId });
  expect(() => runAgent(requestContext)).toThrow("agentId");
});
