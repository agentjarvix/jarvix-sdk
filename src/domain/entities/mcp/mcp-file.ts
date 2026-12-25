import { z } from "zod";

/** The largest file, in bytes: the Runtime's own default limit for media, 25 MiB. */
export const maximumMcpFileBytes = 25 * 1024 * 1024;

const notBlank = /\S/u;
const Base64Schema = z.base64();

/**
 * A file that a client sends in the input of a tool. MCP has only a draft for it, `io.modelcontextprotocol/files`: the
 * names and the keyword are the draft's, and what else it sends, such as its `id`, is ignored. A client finds the file
 * by the keyword and fills it in itself, so a model never writes the content. The transport of an MCP server refuses
 * a call over 4 MiB, so a service that takes a file raises its `maxRequestBodySize`.
 */
export const McpFileSchema = z.object({
  name: z.string().max(256).regex(notBlank),
  /** Such as application/pdf. */
  mimeType: z.string().max(128).regex(notBlank),
  /** In bytes, once decoded. */
  size: z.int().positive().max(maximumMcpFileBytes),
  /**
   * In base64. The check stays out of the JSON Schema: there it is a pattern, and the MCP client overflows its stack
   * when it runs one over a file of several megabytes.
   */
  data: z.string().max(4 * Math.ceil(maximumMcpFileBytes / 3))
    .refine((data) => Base64Schema.safeParse(data).success, "Not base64"),
}).refine((file) => Buffer.byteLength(file.data, "base64") === file.size, {
  path: ["size"],
  error: "The size is not the content's",
}).meta({ "x-mcp-file": { maxSize: maximumMcpFileBytes } });
export type McpFile = z.infer<typeof McpFileSchema>;
