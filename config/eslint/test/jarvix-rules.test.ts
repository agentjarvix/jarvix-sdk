import { type Rule, RuleTester } from "eslint";
import typescript from "typescript-eslint";
import { describe, it } from "vitest";
import { jarvixPlugin } from "../jarvix-rules.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;
const ruleTester = new RuleTester({ languageOptions: { parser: typescript.parser } });

function rule(name: string): Rule.RuleModule
{
  const found = jarvixPlugin.rules?.[name];
  if (found === undefined || typeof found === "function") throw new Error(`Missing Jarvix rule ${name}`);
  return found;
}

const sdk = `${process.cwd()}/src`;

ruleTester.run("sdk-architecture", rule("sdk-architecture"), {
  valid: [
    ...[
      "domain/entities/case/case-status.ts",
      "domain/entities/case/index.ts",
      "domain/repositories/case/i-case-repository.ts",
      "infrastructure/postgresql/case/postgresql-cases.ts",
      "infrastructure/postgresql/index.ts",
      "application/learning/skill-selection.ts",
    ].map((file) => ({ filename: `${sdk}/${file}`, code: "export {};" })),
    {
      filename: `${sdk}/domain/entities/learning/skill.ts`,
      code: "import { z } from \"zod\"; import { createHash } from \"node:crypto\";",
    },
    {
      filename: `${sdk}/infrastructure/postgresql/case/postgresql-cases.ts`,
      code:
        "import type { ICaseRepository } from \"../../../domain/repositories/case/i-case-repository.ts\";",
    },
  ],
  invalid: [
    ...[
      "case/index.ts",
      "case/entities/case-status.ts",
      "domain/entities/case-status.ts",
      "domain/repositories/i-case-repository.ts",
      "domain/case.ts",
      "domain/values/provider/provider-facts.ts",
      "domain/services/case/case-transition-policy.ts",
      "helpers.ts",
      "infrastructure/client.ts",
    ].map((file) => ({
      filename: `${sdk}/${file}`,
      code: "export {};",
      errors: [{ messageId: "placement" }],
    })),
    {
      filename: `${sdk}/domain/entities/case/CaseStatus.ts`,
      code: "export {};",
      errors: [{ messageId: "fileName" }],
    },
    ...[
      "../../../infrastructure/postgresql/generated/index.ts",
      "pg",
      "node:fs/promises",
      "libphonenumber-js",
      "../../../../test/support.ts",
    ].map((source) => ({
      filename: `${sdk}/domain/entities/case/case.ts`,
      code: `import { value } from "${source}";`,
      errors: [{ messageId: "dependency" }],
    })),
    {
      filename: `${sdk}/application/learning/selection.ts`,
      code: "import { value } from \"../../infrastructure/elasticsearch/client.ts\";",
      errors: [{ messageId: "dependency" }],
    },
    {
      filename: `${sdk}/infrastructure/postgresql/client.ts`,
      code: "import { value } from \"../../application/learning/selection.ts\";",
      errors: [{ messageId: "dependency" }],
    },
    {
      filename: `${sdk}/domain/entities/case/case.ts`,
      code: "export const request = () => fetch(\"https://example.invalid\");",
      errors: [{ messageId: "transport" }],
    },
  ],
});
