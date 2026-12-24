# jarvix-sdk

`@jarvix/sdk` is the library the Jarvix projects share: integration contracts, common types and code that
would otherwise repeat. Tables, queries, rules, prompts and configuration stay with the project that owns them.

| Import | Content |
|---|---|
| `@jarvix/sdk/i18n` | Supported locales, locale of a phone address and message rendering from the caller's catalogs |
| `@jarvix/sdk/sentry` | Error reporting initialization |

It needs Node 26.15.1 or later. `pnpm check` runs format, types, lint and tests; `pnpm pack` builds the package.
