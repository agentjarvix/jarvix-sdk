import { describe, expect, it } from "vitest";
import { sentryOptions } from "../src/infrastructure/sentry/index.ts";

const runtime = { serverName: "agent", integrations: [] };
const dsn = "https://public@sentry.example.test/1";

describe("Sentry initialization", () =>
{
  it("stays disabled outside production even with a DSN", () =>
  {
    for (const nodeEnvironment of [undefined, "development", "test"])
    {
      const environment = nodeEnvironment === undefined
        ? { SENTRY_DSN: dsn }
        : { SENTRY_DSN: dsn, NODE_ENV: nodeEnvironment };
      expect(sentryOptions(runtime, environment)?.enabled).toBe(false);
    }
  });

  it("is enabled in production with a 0.1 trace sample rate and GenAI inputs and outputs collected", () =>
  {
    expect(sentryOptions(runtime, { SENTRY_DSN: dsn, NODE_ENV: "production" })).toMatchObject({
      enabled: true,
      environment: "production",
      serverName: "agent",
      tracesSampleRate: 0.1,
      dataCollection: { genAI: { inputs: true, outputs: true } },
    });
  });

  it("does not send conversation text when the project turns it off", () =>
  {
    expect(sentryOptions({ ...runtime, sendConversationText: false }, { NODE_ENV: "production" }))
      .toMatchObject({
        dataCollection: { genAI: { inputs: false, outputs: false } },
      });
  });

  it("passes the expected outcomes to ignore straight to Sentry", () =>
  {
    const ignoreErrors = ["EXPECTED_OUTCOME", /^Expected \d+/u];
    expect(sentryOptions({ ...runtime, ignoreErrors }, { NODE_ENV: "production" })?.ignoreErrors)
      .toStrictEqual(ignoreErrors);
    expect(sentryOptions(runtime, { NODE_ENV: "production" })).not.toHaveProperty("ignoreErrors");
  });
});
