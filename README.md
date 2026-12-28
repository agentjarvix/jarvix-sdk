# Jarvix SDK

`@agentjarvix/sdk` is the TypeScript library for whoever builds on Jarvix Runtime.

Jarvix Runtime is a server that gives an application an agent that talks with people on WhatsApp. The application says
what it wants, such as "ask Ana whether Friday at 9 works for her". The Runtime writes to the people, follows the
conversation until there is a result, and tells the application what happened.

This package has the types, the schemas and the shared code for the three things that you can build around it:

- **An application**, which sends requests to the Runtime and receives its signed notices.
- **A capability**, a package that the Runtime loads to give its agent something new to do.
- **A service**, an API or MCP server that the Runtime or an application calls.

The Runtime itself is not in this package.

## Install

```sh
npm install @agentjarvix/sdk
```

It needs Node 26.15.1 or later, and has only ES modules. There is no import of the whole package: each part has its own.

| Import | What it has | Install it too |
|---|---|---|
| `@agentjarvix/sdk/contract` | What an application and the Runtime send each other, as Zod schemas and types | |
| `@agentjarvix/sdk/webhook` | Signed notices: signing, checking, sending, and when to try again | |
| `@agentjarvix/sdk/capability` | What a capability exports, its manifest, and what the Runtime hands it | `@mastra/core`, `@ai-sdk/provider` |
| `@agentjarvix/sdk/access` | The check of an OAuth access token, and for whom a call to a service is made | |
| `@agentjarvix/sdk/mcp` | Files in the input and in the result of an MCP tool, and a listener for `node:http` | `@modelcontextprotocol/core`, `@modelcontextprotocol/node` |
| `@agentjarvix/sdk/i18n` | The choice of a locale and the messages of your own catalogs, in ICU MessageFormat | |
| `@agentjarvix/sdk/ownership` | One run at a time among many processes, held by a PostgreSQL session | `pg`, `@types/pg` |
| `@agentjarvix/sdk/overture` | A reader of the catalog and the Parquet files of Overture Maps | `hyparquet` |
| `@agentjarvix/sdk/region-boundary` | The boundary of a region, read from WKB, and whether a point is inside it | `hyparquet` |
| `@agentjarvix/sdk/sentry` | The start of Sentry's error reporting | |

## An application

Check a request before you send it:

```ts
import { type RequestInput, RequestSchema } from "@agentjarvix/sdk/contract";

const request: RequestInput = {
  kind: "OBJECTIVE",
  externalTenantId: "clinic-1",
  externalRequestId: "appointment-52",
  goal: "Ask Ana whether Friday at 9 works for her.",
  people: [
    { externalPersonId: "ana", name: "Ana", addresses: [{ channel: "WHATSAPP", address: "+550000000001" }] },
  ],
};

const checked = RequestSchema.parse(request);
```

Read a notice that the Runtime sent. `body` is the text exactly as it arrived, before any JSON parsing:

```ts
import { type ReceivedOutboxEvent, ReceivedOutboxEventSchema } from "@agentjarvix/sdk/contract";
import { verifyWebhook } from "@agentjarvix/sdk/webhook";

export function readNotice(headers: Record<string, string>, body: string, secret: string): ReceivedOutboxEvent
{
  return ReceivedOutboxEventSchema.parse(verifyWebhook({ headers, body, secret }));
}
```

`verifyWebhook` throws `WebhookRefused` when the signature is wrong or the notice is more than five minutes old. The
same notice may arrive twice, with the same `id`.

What you send is strict: an unknown field is refused. To read what the Runtime sends, use the schemas whose names start
with `Received`: they accept what a newer Runtime added.

## A capability

The entry module of the package exports a factory. The Runtime calls it once, with everything that the capability may
use:

```ts
import { defineCapability } from "@agentjarvix/sdk/capability";

export default defineCapability((host) => ({
  context: async (run) =>
    run.personId === null
      ? {}
      : { note: await host.data.read("note", { personId: run.personId }, run.requestContext) },
}));
```

Here, the model sees in each turn the note that the capability kept about the person. A capability may also bring tools,
workflows and timers. `CapabilityManifestSchema` checks its `plugin.json`.

## A service

```ts
import { createAccessVerifier, readServiceCaller, type ServiceCaller } from "@agentjarvix/sdk/access";

const verify = createAccessVerifier({
  issuer: "https://login.example.com",
  audience: "https://reminders.example.com",
  jwksUri: "https://login.example.com/jwks",
});

export async function callerOf(token: string, headers: Headers): Promise<ServiceCaller>
{
  const applicationId = await verify(token);
  return readServiceCaller(headers, { applicationId, trusted: applicationId === "jarvix-runtime" });
}
```

Only a caller that you trust, such as the Runtime, may call in the name of another application.

## Before you use the Sentry part

`initializeSentry` sends errors and traces only when `NODE_ENV` is `production` and `SENTRY_DSN` is set. The traces
include the prompts and the answers of model calls, which may have personal data. To remove them, pass `beforeSendSpan`.

## Versions

While the version starts with 0, a new minor version may change what already exists. Install an exact version.

## Development

```sh
pnpm install
pnpm check
pnpm pack
```

`pnpm check` runs the format, type and lint checks and the tests. One test file needs PostgreSQL: it starts one in Docker
or, when `SDK_TEST_POSTGRES_URL` is set, uses the server at that URL. `pnpm pack` builds the package.

## License

[Apache License 2.0](LICENSE)
