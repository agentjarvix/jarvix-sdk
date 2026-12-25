# jarvix-sdk

`@agentjarvix/sdk` is the library the Jarvix projects share: integration contracts, common types and code that
would otherwise repeat. Tables, queries, rules, prompts and configuration stay with the project that owns them.

| Import | Content |
|---|---|
| `@agentjarvix/sdk/access` | Check of the accesses that an external OAuth provider issues to applications, and for whom a call to a service is made |
| `@agentjarvix/sdk/capability` | What a capability of the Runtime exports, its manifest and what the Runtime hands it. The project installs `@mastra/core` and `@ai-sdk/provider`, for their types |
| `@agentjarvix/sdk/contract` | What applications and the Runtime send each other, the same through the API, MCP and A2A |
| `@agentjarvix/sdk/i18n` | Locale resolution and message rendering, from the caller's catalogs |
| `@agentjarvix/sdk/mcp` | A file in the input and in the result of an MCP tool. The project installs `@modelcontextprotocol/sdk` |
| `@agentjarvix/sdk/overture` | Reader of Overture's catalog and Parquet files. The project installs `hyparquet` |
| `@agentjarvix/sdk/ownership` | One run at a time, held by a PostgreSQL session. The project installs `pg` |
| `@agentjarvix/sdk/region-boundary` | Reading of a region's boundary and whether a point is inside it. The project installs `hyparquet` |
| `@agentjarvix/sdk/sentry` | Error reporting initialization |
| `@agentjarvix/sdk/webhook` | Signed notices to an application: the common fields, the signature, the sending and when to try again |

It needs Node 26.15.1 or later. `pnpm check` runs format, types, lint and tests, with PostgreSQL through
Testcontainers; `pnpm pack` builds the package.
