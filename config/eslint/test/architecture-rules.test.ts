import { ESLint } from "eslint";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const eslint = new ESLint({
  cwd: repositoryRoot,
  overrideConfigFile: `${repositoryRoot}config/eslint/eslint.config.js`,
});

interface RejectionCase
{
  readonly description: string;
  readonly filePath: string;
  readonly code: string;
  readonly ruleId: string;
}

const sdkProbe = "src/domain/entities/case/rejection-probe.ts";
const rejections: readonly RejectionCase[] = [
  {
    description: "an inline object type",
    filePath: sdkProbe,
    code: "export function probe(value: { name: string }): string { return value.name; }",
    ruleId: "no-restricted-syntax",
  },
  {
    description: "a type assertion",
    filePath: sdkProbe,
    code: "export const probe = (value: unknown): string => value as string;",
    ruleId: "@typescript-eslint/consistent-type-assertions",
  },
  {
    description: "an SDK entity without a subdomain",
    filePath: "src/domain/entities/rejection-probe.ts",
    code: "export const probe = 1;",
    ruleId: "jarvix/sdk-architecture",
  },
  {
    description: "an SDK entity importing persistence",
    filePath: sdkProbe,
    code: "export { client } from \"../../../infrastructure/postgresql/index.ts\";",
    ruleId: "jarvix/sdk-architecture",
  },
  {
    description: "an SDK domain network call",
    filePath: sdkProbe,
    code: "export const probe = () => fetch(\"https://example.invalid\");",
    ruleId: "jarvix/sdk-architecture",
  },
];

describe("configured architecture and TypeScript enforcement", () =>
{
  it.each(rejections)("rejects $description through its actual rule", async ({ filePath, code, ruleId }) =>
  {
    const [result] = await eslint.lintText(code, { filePath: `${repositoryRoot}${filePath}` });
    expect(result).toBeDefined();
    expect(result?.fatalErrorCount).toBe(0);
    expect(result?.messages.map((message) => message.ruleId)).toContain(ruleId);
  });

  it("accepts a schema and its type in a domain subdomain", async () =>
  {
    const code =
      "import { z } from \"zod\"; export const StatusSchema = z.enum([\"NEW\", \"DONE\"]); export type Status = z.infer<typeof StatusSchema>;";
    const [result] = await eslint.lintText(code, { filePath: `${repositoryRoot}${sdkProbe}` });
    expect(result?.messages).toEqual([]);
  });
});
