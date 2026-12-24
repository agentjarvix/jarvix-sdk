import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { EnvoyFileSchema, maximumEnvoyFileBytes } from "../src/domain/entities/contract/index.ts";

const receipt = {
  fileName: "recibo.pdf",
  contentType: "application/pdf",
  contentBase64: Buffer.from("A receipt").toString("base64"),
};
const AttachInputSchema = z.strictObject({
  receipt: EnvoyFileSchema.describe("The receipt of the purchase"),
  other: EnvoyFileSchema.optional(),
});
const AttachOutputSchema = z.strictObject({ file: EnvoyFileSchema });

const published = {
  title: "EnvoyFile",
  type: "object",
  properties: {
    fileName: { type: "string" },
    contentType: { type: "string" },
    contentBase64: { type: "string" },
  },
  required: ["fileName", "contentType", "contentBase64"],
  additionalProperties: false,
};

describe("a file of a service's tool", () =>
{
  const server = new McpServer({ name: "service", version: "1.0.0" });
  const client = new Client({ name: "envoy", version: "1.0.0" });

  beforeEach(async () =>
  {
    server.registerTool(
      "attach",
      { inputSchema: AttachInputSchema, outputSchema: AttachOutputSchema },
      (input) => ({ content: [], structuredContent: { file: input.receipt } }),
    );
    const [service, envoy] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(service), client.connect(envoy)]);
  });
  afterEach(async () =>
  {
    await client.close();
  });

  it("keeps its title and its exact fields in the schemas that MCP publishes, and goes through at full size", async () =>
  {
    const { tools: [tool] } = await client.listTools();
    expect(tool?.inputSchema.properties).toMatchObject({
      receipt: { ...published, description: "The receipt of the purchase" },
      other: published,
    });
    expect(tool?.outputSchema?.properties).toMatchObject({ file: published });
    const largest = { ...receipt, contentBase64: Buffer.alloc(maximumEnvoyFileBytes, 7).toString("base64") };
    const { structuredContent } = await client.callTool({ name: "attach", arguments: { receipt: largest } });
    // Compared as a whole, a difference would print the file.
    expect(AttachOutputSchema.parse(structuredContent).file.contentBase64 === largest.contentBase64).toBe(
      true,
    );
  });
});

describe("the fields of a file", () =>
{
  it.each([
    ["content that is not base64", { contentBase64: "not base64!" }],
    ["content without its padding", { contentBase64: "QQ" }],
    ["a blank name", { fileName: " " }],
    ["a blank type", { contentType: "" }],
    ["a field it does not have", { url: "https://files.example.test/1" }],
  ])("refuses %s", (_name, wrong) =>
  {
    expect(EnvoyFileSchema.safeParse(receipt).success).toBe(true);
    expect(EnvoyFileSchema.safeParse({ ...receipt, ...wrong }).success).toBe(false);
  });

  it("refuses a file over the limit", () =>
  {
    const contentBase64 = Buffer.alloc(maximumEnvoyFileBytes + 3).toString("base64");
    expect(EnvoyFileSchema.safeParse({ ...receipt, contentBase64 }).success).toBe(false);
  });
});
