<p align="center">
  <a href="https://agentjarvix.com/en/developers/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/agentjarvix/jarvix-sdk/main/assets/jarvix-logo-dark.svg">
      <img src="https://raw.githubusercontent.com/agentjarvix/jarvix-sdk/main/assets/jarvix-logo-light.svg" alt="Jarvix" height="56">
    </picture>
  </a>
</p>

<h1 align="center">Jarvix SDK</h1>

<p align="center">
  <strong>The TypeScript SDK for Jarvix, the AI agent runtime that gets things done with people</strong><br>
  on WhatsApp, Telegram, Teams, Slack and Discord. Typed contracts, signed webhooks, capabilities and MCP services.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@agentjarvix/sdk"><img alt="npm" src="https://img.shields.io/npm/v/@agentjarvix/sdk?color=FF4D17&label=npm"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-111110"></a>
  <a href="https://agentjarvix.com/en/docs/"><img alt="Docs" src="https://img.shields.io/badge/docs-agentjarvix.com-111110"></a>
  <a href="https://github.com/agentjarvix/community"><img alt="Community" src="https://img.shields.io/badge/community-GitHub-111110"></a>
</p>

<p align="center">
  <a href="https://agentjarvix.com/en/docs/">Docs</a> ·
  <a href="https://agentjarvix.com/en/docs/quickstart/">Quickstart</a> ·
  <a href="https://agentjarvix.com/en/developers/">Jarvix for developers</a> ·
  <a href="https://github.com/agentjarvix/community">Community</a>
</p>

---

`@agentjarvix/sdk` is the TypeScript library for whoever builds on Jarvix Runtime: developers who connect an app to
Jarvix, and developers who extend the agent with capabilities and services.

Jarvix Runtime gives an app an agent that talks with people. The app says what it wants, such as "ask Ana whether Friday
at 9 works for her". The Runtime writes to the people, follows the conversation until there is a result, and tells the
app what happened.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/agentjarvix/jarvix-sdk/main/assets/diagram-dark.png">
  <img src="https://raw.githubusercontent.com/agentjarvix/jarvix-sdk/main/assets/diagram-light.png" alt="Your app sends a typed request to Jarvix Runtime, which talks with people on WhatsApp, Telegram, Teams, Slack and Discord, and sends the result back as a signed notice. A capability gives the agent something new to do; a service is an API or MCP server that it calls. Each part has its own import in the SDK." width="100%">
</picture>

This package has the types, the schemas and the shared code for the three things that you can build around it:

- **An app**, which sends requests to the Runtime and receives its signed notices.
- **A capability**, a package that the Runtime loads to give its agent something new to do.
- **A service**, an API or MCP server that the Runtime or an app calls.

The Runtime itself is not in this package.

## Install

```sh
npm install @agentjarvix/sdk
```

It needs Node 26.15.1 or later, and has only ES modules. There is no import of the whole package: each part has its own.

| Import | What it has | Install it too |
|---|---|---|
| `@agentjarvix/sdk/contract` | What an app and the Runtime send each other, as Zod schemas and types | |
| `@agentjarvix/sdk/web-channel` | The conversation of a person with the agent, on a page of your app. It runs in a browser | |
| `@agentjarvix/sdk/webhook` | Signed notices: signing, checking, sending, and when to try again | |
| `@agentjarvix/sdk/capability` | What a capability exports, its manifest, and what the Runtime hands it | `@mastra/core`, `@ai-sdk/provider` |
| `@agentjarvix/sdk/access` | The check of an OAuth access token, and for whom a call to a service is made | |
| `@agentjarvix/sdk/mcp` | Files in the input and in the result of an MCP tool, and a listener for `node:http` | `@modelcontextprotocol/core`, `@modelcontextprotocol/node` |
| `@agentjarvix/sdk/ownership` | One run at a time among many processes, held by a PostgreSQL session | `pg`, `@types/pg` |
| `@agentjarvix/sdk/overture` | A reader of the catalog and the Parquet files of Overture Maps | `hyparquet` |
| `@agentjarvix/sdk/region-boundary` | The boundary of a region, read from WKB, and whether a point is inside it | `hyparquet` |

## An app

Check a request before you send it:

```ts
import { type RequestInput, RequestSchema } from "@agentjarvix/sdk/contract";

const request: RequestInput = {
  kind: "OBJECTIVE",
  externalTenantId: "clinic-1",
  externalAgentId: "reception",
  externalRequestId: "appointment-52",
  goal: "Ask Ana whether Friday at 9 works for her.",
  people: [
    { externalPersonId: "ana", name: "Ana", addresses: [{ channel: "WHATSAPP", address: "+550000000001" }] },
  ],
};

const checked = RequestSchema.parse(request);
```

A tenant is a customer, such as a clinic. It has one or more agents, and each has its own people, conversations and
number.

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

A call to the Runtime takes at most 1 MiB. A larger one gets 413 `request_too_large`, even when each of its texts is
within its own limit. A file is sent on its own and does not count.

## A conversation on your page

Your server asks the Runtime for an access of one person, with
`POST /v1/tenants/{externalTenantId}/agents/{externalAgentId}/web/accesses`, and gives its `token` to the page. Your own
key never reaches the browser. An access lasts 10 minutes, and the client asks for another by itself:

```ts
import { openWebConversation } from "@agentjarvix/sdk/web-channel";

const conversation = openWebConversation({
  runtimeUrl: "https://runtime.example.com",
  access: async () => (await fetch("/conversation-access", { method: "POST" })).text(),
});

await conversation.send({ text: "Do you have a table for Friday?" });
for await (const event of conversation.events())
{
  if (event.type === "message") console.log(event.number, event.message.direction, event.message.content);
  else console.log(event.text ?? "");
}
```

`events` brings the conversation from its start, or from after the last message that you have. When the connection
drops, it goes on from there, with nothing lost or repeated. The Runtime only answers the sites that your app
listed.

A message may bring what the person has open on the page, as `send(message, { context })`: an object with an `id` and up
to 16 KB of your own, such as the page and its fields. The agent uses it for the answer to that message only, as
information and never as an order. Never put a password, a key or the data of a card in it.

An agent may take only so many messages of one person in 24 hours. Past that, `send` throws `WebDailyLimitReached`, whose
`resetsAt` says when they may write again.

A text is plain, never HTML, so show it as text and keep its line breaks. The agent marks its own as a chat does, and
your page shows the marks: `*emphasis*`, with one asterisk, and lists whose lines begin with `- ` or `1. `.

A text may come with an `action`, which one of your own MCP tools proposed: a route of yours, its body and what changes,
ready to be shown. The tool returns it as `action` in its structured content, as `ProposedActionSchema` says. Nothing
was done yet. Show the changes with a button, and call the route with the person's own session when they press it. Call
only the routes that your page lists itself, and let the route check the person again.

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
  const platformId = await verify(token);
  return readServiceCaller(headers, { platformId, trusted: platformId === "jarvix-runtime" });
}
```

Only a caller that you trust, such as the Runtime, may call in the name of another platform.

The caller says the platform, the tenant and the agent. A call from a Runtime older than 0.4.0 says no tenant: a service
that keeps anything by tenant answers it with 400.

At an address that only the platform's own code calls, such as `/mcp/platform`, use `readPlatformCaller`. A call without
an agent is there for the whole customer.

## Versions

While the version starts with 0, a new minor version may change what already exists. Install an exact version.

0.7.0 adds the following, and everything that an app sent with 0.6.0 is still accepted:

- An operator, which whoever runs the Runtime lets act on every platform, names the platform in `x-jarvix-platform`. It
  reads the platforms and the numbers that stopped, renames a tenant, sets its maximum, and turns an agent on or off.
- `spendingLimitPeriod` says whether the maximum of a tenant or of an agent counts everything since the first day, or
  the month. Without it, it counts everything, as before. `spentThisMonthUsd` is what was spent in the month.
- With `keptDocuments` on, a person or a group may ask an agent to keep documents and links and answer from them later.
  `keptDocumentsLimit` is how many. It starts off, and is not available yet: the field is there for when it is.
- With `sitesByConversation` on, a person may ask an agent to use a site that they name. It starts off.

0.6.0 changes what an app sends and reads about whom an agent answers and whom it asks:

- An agent's `answeredNumbers` becomes `answeredPeople`. Send people by their ids, or addresses such as a telephone;
  read each person with all of their addresses.
- The `phone` of a member of the team, of a tenant's owner and of `ownerFallback` becomes `addresses`, and a member's
  `wrongNumberAt` is on each address.

## Development

```sh
pnpm install
pnpm check
pnpm pack
```

`pnpm check` runs the format, type and lint checks and the tests. One test file needs PostgreSQL: it starts one in Docker
or, when `SDK_TEST_POSTGRES_URL` is set, uses the server at that URL. `pnpm pack` builds the package.

## Get help and contribute

Questions, requests, ideas and bugs, for this package or anywhere in Jarvix, all go to
[agentjarvix/community](https://github.com/agentjarvix/community), so nothing gets split:

- [Ask a question](https://github.com/agentjarvix/community/discussions/categories/q-a)
- [Report a bug](https://github.com/agentjarvix/community/issues/new?template=bug-report.yml)
- [Request something your app needs](https://github.com/agentjarvix/community/issues/new?template=app-request.yml)

Pull requests are welcome here: read [CONTRIBUTING.md](https://github.com/agentjarvix/.github/blob/main/CONTRIBUTING.md)
first. A suspected vulnerability never goes in public: use **Report a vulnerability** in this repository's **Security**
tab, as [SECURITY.md](https://github.com/agentjarvix/.github/blob/main/SECURITY.md) says.

## Jarvix

- [agentjarvix.com](https://agentjarvix.com/en/): what Jarvix is and what it does.
- [Docs](https://agentjarvix.com/en/docs/), in English, Portuguese and Spanish, with a
  [Markdown version for AI agents](https://agentjarvix.com/llms.txt).
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests, ideas and bugs.

## License

[Apache License 2.0](LICENSE)
