# jarvix-sdk

`@jarvix/sdk` is the library the Jarvix projects share: integration contracts, common types and code that
would otherwise repeat. Tables, queries, rules, prompts and configuration stay with the project that owns them.

| Import | Content |
|---|---|
| `@jarvix/sdk/access` | Check of the accesses that an external OAuth provider issues to applications |
| `@jarvix/sdk/i18n` | Locale resolution and message rendering, from the caller's catalogs |
| `@jarvix/sdk/sentry` | Error reporting initialization |

It needs Node 26.15.1 or later. `pnpm check` runs format, types, lint and tests; `pnpm pack` builds the package.
