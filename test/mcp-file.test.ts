import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  fileFromResource,
  fileResource,
  FileResourceInvalid,
  maximumMcpFileBytes,
  McpFileSchema,
} from "../src/infrastructure/mcp/index.ts";

const bytes = Buffer.from("A receipt");
const receipt = {
  name: "recibo.pdf",
  mimeType: "application/pdf",
  size: bytes.length,
  data: bytes.toString("base64"),
};
const AttachInputSchema = z.strictObject({
  receipt: McpFileSchema.describe("The receipt of the purchase"),
  other: McpFileSchema.optional(),
});
const AttachOutputSchema = z.strictObject({ attached: z.string() });
const AddressSchema = z.object({ port: z.number() });

/** A service with one tool, which returns the file it receives. */
async function answer(request: IncomingMessage, response: ServerResponse): Promise<void>
{
  const service = new McpServer({ name: "service", version: "1.0.0" });
  service.registerTool(
    "attach",
    { inputSchema: AttachInputSchema, outputSchema: AttachOutputSchema },
    ({ receipt: { name, mimeType, data } }) => ({
      structuredContent: { attached: name },
      content: [
        { type: "text", text: name },
        fileResource("finances://receipts/12", name, mimeType, Buffer.from(data, "base64")),
      ],
    }),
  );
  const transport = new StreamableHTTPServerTransport({
    enableJsonResponse: true,
    maxRequestBodySize: 2 * maximumMcpFileBytes,
  });
  await service.connect(transport);
  await transport.handleRequest(request, response);
}

describe("a file of a service's tool, over HTTP", () =>
{
  const http = createServer((request, response) => void answer(request, response));
  const client = new Client({ name: "application", version: "1.0.0" });

  beforeAll(async () =>
  {
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const { port } = AddressSchema.parse(http.address());
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${String(port)}/mcp`)));
  });
  afterAll(async () =>
  {
    await client.close();
    http.close();
  });

  it("is marked with the keyword of MCP's draft in the published input, with no pattern in its content", async () =>
  {
    const { tools: [tool] } = await client.listTools();
    const marked = { type: "object", "x-mcp-file": { maxSize: maximumMcpFileBytes } };
    expect(tool?.inputSchema.properties).toMatchObject({
      receipt: { ...marked, description: "The receipt of the purchase" },
      other: marked,
    });
    expect(tool?.inputSchema.properties?.["receipt"]).not.toHaveProperty("properties.data.pattern");
  });

  it("goes to the service and comes back beside the structured output, at full size", async () =>
  {
    const content = Buffer.alloc(maximumMcpFileBytes, 7);
    const largest = { ...receipt, size: content.length, data: content.toString("base64") };
    const result = CallToolResultSchema.parse(
      await client.callTool({ name: "attach", arguments: { receipt: largest } }),
    );
    expect(result.structuredContent).toEqual({ attached: receipt.name });
    const [, embedded] = result.content;
    const file = fileFromResource(embedded?.type === "resource" ? embedded.resource : undefined);
    expect({ name: file.name, mimeType: file.mimeType }).toEqual({
      name: receipt.name,
      mimeType: receipt.mimeType,
    });
    // Compared as a whole, a difference would print the file.
    expect(content.equals(file.bytes)).toBe(true);
  });
});

describe("the file that a client sends", () =>
{
  it("ignores what else the draft sends", () =>
  {
    expect(McpFileSchema.parse({ ...receipt, id: "file-1" })).toEqual(receipt);
  });

  it.each([
    ["content that is not base64", { data: "not base64!" }],
    ["no content", { data: "", size: 0 }],
    ["a size that is not the content's", { size: bytes.length + 1 }],
    ["a blank name", { name: " " }],
    ["a blank type", { mimeType: "" }],
  ])("refuses %s", (_name, wrong) =>
  {
    expect(McpFileSchema.safeParse({ ...receipt, ...wrong }).success).toBe(false);
  });

  it("refuses a file one byte over the limit", () =>
  {
    const content = Buffer.alloc(maximumMcpFileBytes + 1);
    const over = { ...receipt, size: content.length, data: content.toString("base64") };
    expect(McpFileSchema.safeParse(over).success).toBe(false);
  });
});

describe("the file that a tool returns", () =>
{
  it.each(["recibo.pdf", "Março 2026/São Paulo #1?.xlsx", "100%.zip"])("keeps its name: %s", (name) =>
  {
    const { resource } = fileResource("finances://receipts/12", name, "application/pdf", bytes);
    expect(fileFromResource(resource)).toEqual({ name, mimeType: "application/pdf", bytes });
  });

  it("holds only its own bytes, when they are a part of others", () =>
  {
    const { resource } = fileResource(
      "finances://receipts/12",
      "a",
      "text/plain",
      new Uint8Array(bytes).subarray(2),
    );
    expect(fileFromResource(resource).bytes).toEqual(bytes.subarray(2));
  });

  const resource = {
    uri: "finances://receipts/12/recibo.pdf",
    mimeType: "application/pdf",
    blob: receipt.data,
  };
  it.each([
    ["no type", { ...resource, mimeType: undefined }],
    ["a blank type", { ...resource, mimeType: " " }],
    ["a bad blob", { ...resource, blob: "not base64!" }],
    ["text instead of a blob", { uri: resource.uri, mimeType: "text/plain", text: "A receipt" }],
    ["no name", { ...resource, uri: "finances://receipts/12/" }],
    ["a name that is not encoded", { ...resource, uri: "finances://receipts/12/100%.pdf" }],
    ["nothing", undefined],
  ])("refuses %s", (_name, wrong) =>
  {
    expect(() => fileFromResource(wrong)).toThrow(FileResourceInvalid);
  });

  it("takes a file at the limit", () =>
  {
    const blob = Buffer.alloc(maximumMcpFileBytes).toString("base64");
    expect(fileFromResource({ ...resource, blob }).bytes.length).toBe(maximumMcpFileBytes);
  });

  it("refuses a file one byte over the limit, without decoding it", () =>
  {
    const blob = Buffer.alloc(maximumMcpFileBytes + 1).toString("base64");
    const decoders = [vi.spyOn(globalThis, "atob"), vi.spyOn(Buffer, "from")];
    try
    {
      expect(() => fileFromResource({ ...resource, blob })).toThrow(FileResourceInvalid);
      for (const decoder of decoders) expect(decoder).not.toHaveBeenCalled();
    }
    finally
    {
      for (const decoder of decoders) decoder.mockRestore();
    }
  });
});
