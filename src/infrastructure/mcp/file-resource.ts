import { BlobResourceContentsSchema, type EmbeddedResource } from "@modelcontextprotocol/sdk/types.js";
import { FileResourceInvalid } from "../../domain/exceptions/mcp/file-resource-invalid.ts";

/** A file that a tool returned. */
export interface ReturnedFile
{
  /** As the service wrote it: whoever uses it as a path takes only what is safe. */
  readonly name: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/**
 * A file in the `content` of a tool's result, as MCP's embedded resource. MCP has no field for its name, so it is the
 * last part of the URI, after `folder`, such as finances://receipts/12. The tool declares an `outputSchema`, without
 * the file, and says the file in one short text: without the schema, some clients show the model the whole content.
 */
export function fileResource(
  folder: string,
  name: string,
  mimeType: string,
  bytes: Uint8Array,
): EmbeddedResource
{
  const blob = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  return { type: "resource", resource: { uri: `${folder}/${encodeURIComponent(name)}`, mimeType, blob } };
}

function nameIn(uri: string): string
{
  try
  {
    return decodeURIComponent(uri.slice(uri.lastIndexOf("/") + 1));
  }
  catch
  {
    throw new FileResourceInvalid("its name is not encoded");
  }
}

/** Reads the file back from the `resource` of an embedded resource. Throws `FileResourceInvalid`. */
export function fileFromResource(resource: unknown): ReturnedFile
{
  const read = BlobResourceContentsSchema.safeParse(resource);
  if (!read.success) throw new FileResourceInvalid("it has no content in base64");
  const { uri, mimeType, blob } = read.data;
  if (mimeType === undefined || mimeType.trim() === "") throw new FileResourceInvalid("it has no type");
  const name = nameIn(uri);
  if (name.trim() === "") throw new FileResourceInvalid("it has no name");
  return { name, mimeType, bytes: Buffer.from(blob, "base64") };
}
