import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { once } from "node:events";
import { createServer } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { mcpRequestListener } from "../src/infrastructure/mcp/index.ts";

const AddressSchema = z.object({ port: z.number() });
const EchoInputSchema = z.strictObject({ text: z.string() });

function buildService(): McpServer
{
  const service = new McpServer({ name: "service", version: "1.0.0" });
  service.registerTool(
    "echo",
    { inputSchema: EchoInputSchema },
    ({ text }) => ({ content: [{ type: "text", text }] }),
  );
  return service;
}

describe("a service on node:http, through its request listener", () =>
{
  const http = createServer((request, response) =>
    void mcpRequestListener(createMcpHandler(buildService))(request, response)
  );
  const url = new URL("http://127.0.0.1/mcp");

  beforeAll(async () =>
  {
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    url.port = String(AddressSchema.parse(http.address()).port);
  });
  afterAll(() =>
  {
    http.close();
  });

  it.each(
    [
      ["modern", { versionNegotiation: { mode: { pin: "2026-07-28" } } }],
      ["legacy", {}],
    ] as const,
  )("answers a %s client at the same address", async (era, options) =>
  {
    const client = new Client({ name: "application", version: "1.0.0" }, options);
    await client.connect(new StreamableHTTPClientTransport(url));
    try
    {
      expect(client.getProtocolEra()).toBe(era);
      const result = await client.callTool({ name: "echo", arguments: { text: "hello" } });
      expect(result.content).toEqual([{ type: "text", text: "hello" }]);
    }
    finally
    {
      await client.close();
    }
  });
});
