# jarvix-sdk

`@jarvix/sdk` is the library the Jarvix projects share: integration contracts, common types and code that
would otherwise repeat. Tables, queries, rules, prompts and configuration stay with the project that owns them.

| Import | Content |
|---|---|
| `@jarvix/sdk/access` | Check of the accesses that an external OAuth provider issues to applications, and for whom a call to a service is made |
| `@jarvix/sdk/capability` | What a capability of Envoy exports, its manifest and what Envoy hands it. The project installs `@mastra/core` and `@ai-sdk/provider`, for their types |
| `@jarvix/sdk/contract` | What applications and Envoy send each other, the same through the API, MCP and A2A |
| `@jarvix/sdk/i18n` | Locale resolution and message rendering, from the caller's catalogs |
| `@jarvix/sdk/mcp` | A file in the input and in the result of an MCP tool. The project installs `@modelcontextprotocol/sdk` |
| `@jarvix/sdk/overture` | Reader of Overture's catalog and Parquet files. The project installs `hyparquet` |
| `@jarvix/sdk/ownership` | One run at a time, held by a PostgreSQL session. The project installs `pg` |
| `@jarvix/sdk/region-boundary` | Reading of a region's boundary and whether a point is inside it. The project installs `hyparquet` |
| `@jarvix/sdk/sentry` | Error reporting initialization |
| `@jarvix/sdk/webhook` | Signed notices to an application: the common fields, the signature, the sending and when to try again |

It needs Node 26.15.1 or later. `pnpm check` runs format, types, lint and tests, with PostgreSQL through
Testcontainers; `pnpm pack` builds the package.
