import { z } from "zod";

/** The largest file, in bytes: Envoy's own default limit for media, 25 MiB. */
export const maximumEnvoyFileBytes = 25 * 1024 * 1024;

const notBlank = /\S/u;
const Base64Schema = z.base64();

function isBase64(content: string): boolean
{
  return Base64Schema.safeParse(content).success;
}

/**
 * A file in the input or in the output of a service's tool. Envoy recognizes it by its title and these exact fields,
 * and puts the file in or takes it out itself: the model never sees the content.
 */
export const EnvoyFileSchema = z.strictObject({
  fileName: z.string().max(256).regex(notBlank),
  /** Such as application/pdf. */
  contentType: z.string().max(128).regex(notBlank),
  /**
   * The check stays out of the JSON Schema: there it is a pattern, and the MCP client overflows its stack when it runs
   * one over a file of several megabytes.
   */
  contentBase64: z.string().max(4 * Math.ceil(maximumEnvoyFileBytes / 3)).refine(isBase64, "Not base64"),
}).meta({ title: "EnvoyFile" });
export type EnvoyFile = z.infer<typeof EnvoyFileSchema>;
