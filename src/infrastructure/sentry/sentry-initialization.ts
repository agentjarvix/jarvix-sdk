import * as Sentry from "@sentry/node";

export type SentryIntegration = ReturnType<typeof Sentry.getDefaultIntegrations>[number];
export type SentryOptions = Parameters<typeof Sentry.init>[0];
export type SentryBeforeSendSpan = NonNullable<NonNullable<SentryOptions>["beforeSendSpan"]>;

export interface SentryInitializationOptions
{
  readonly serverName: string;
  readonly integrations: readonly SentryIntegration[];
  /** Messages of expected outcomes that are not errors; Sentry drops events matching them. */
  readonly ignoreErrors?: readonly (string | RegExp)[];
  /** Changes each span before it is sent, such as removing conversation text from it. */
  readonly beforeSendSpan?: SentryBeforeSendSpan;
}

const productionEnvironment = "production";
const productionTracesSampleRate = 0.1;

/**
 * Sentry is active only in production, read from the runtime image's `NODE_ENV`. A present `SENTRY_DSN`
 * alone never enables it. The DSN comes from `SENTRY_DSN` and the release from `SENTRY_RELEASE`.
 */
export function sentryOptions(
  options: SentryInitializationOptions,
  environment: NodeJS.ProcessEnv = process.env,
): SentryOptions
{
  const runtimeEnvironment = environment["NODE_ENV"] ?? "development";
  return {
    enabled: runtimeEnvironment === productionEnvironment,
    environment: runtimeEnvironment,
    serverName: options.serverName,
    tracesSampleRate: productionTracesSampleRate,
    // Prompts and outputs of model calls go to Sentry by the user's decision, not by the library default.
    dataCollection: { genAI: { inputs: true, outputs: true } },
    integrations: [...options.integrations],
    ...(options.ignoreErrors === undefined ? {} : { ignoreErrors: [...options.ignoreErrors] }),
    ...(options.beforeSendSpan === undefined ? {} : { beforeSendSpan: options.beforeSendSpan }),
  };
}

/** Loaded through `node --import` before the runtime entry point so auto-instrumentation can hook modules. */
export function initializeSentry(options: SentryInitializationOptions): void
{
  Sentry.init(sentryOptions(options));
}
