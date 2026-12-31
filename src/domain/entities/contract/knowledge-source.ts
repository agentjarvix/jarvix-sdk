import { z } from "zod";
import { ExternalIdSchema, UnknownValueSchema, UsedByAgentsSchema, UtcInstantSchema } from "./values.ts";

/** The language that a source is written in, which the search by words depends on. */
export const SourceLanguageSchema = z.enum(["PORTUGUESE", "ENGLISH", "OTHER"]);
export type SourceLanguage = z.infer<typeof SourceLanguageSchema>;

const WebSourceSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  kind: z.enum(["SITE", "FILE"]),
  address: z.url({ protocol: /^https?$/u, hostname: z.regexes.domain }).max(2_000),
  language: SourceLanguageSchema,
  externalAgentIds: UsedByAgentsSchema.default(null),
});

const NoteSourceSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  kind: z.literal("NOTE"),
  text: z.string().trim().min(1).max(8_000),
  language: SourceLanguageSchema,
  externalAgentIds: UsedByAgentsSchema.default(null),
});

/**
 * Gives the Knowledge Base a site, with its pages, one file by its address on the web, or a note with what the team said.
 * A site and a file are read as soon as their turn comes, and again from time to time. A note is there at once. Adding a
 * source studies nothing: a study is started apart.
 */
export const AddKnowledgeSourceSchema = z.discriminatedUnion("kind", [WebSourceSchema, NoteSourceSchema]);
export type AddKnowledgeSource = z.infer<typeof AddKnowledgeSourceSchema>;

/** Changes the agents that use a source. An agent that is left out no longer finds anything of it. */
export const ChangeKnowledgeSourceSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  sourceId: z.uuid(),
  externalAgentIds: UsedByAgentsSchema,
});
export type ChangeKnowledgeSource = z.infer<typeof ChangeKnowledgeSourceSchema>;

/** The source that was added. */
export const AddedKnowledgeSourceSchema = z.strictObject({ sourceId: z.uuid() });
export type AddedKnowledgeSource = z.infer<typeof AddedKnowledgeSourceSchema>;

export const ReceivedAddedKnowledgeSourceSchema = z.object({ sourceId: z.uuid() });
export type ReceivedAddedKnowledgeSource = z.infer<typeof ReceivedAddedKnowledgeSourceSchema>;

/** How far the study of what a file says now is. */
export const FileStudyStateSchema = z.enum([
  /** The file is still to be read, or its study to begin. It begins by itself. */
  "WAITING",
  "READING",
  "DONE",
  /** It ended without all of the file. It is tried again only when it is asked for. */
  "FAILED",
  /** Nothing studied the file, because the tenant is at its maximum. */
  "SPENDING_LIMIT",
  /** Nothing studied the file, and nothing will until it is asked for. */
  "NOT_STUDIED",
]);
export type FileStudyState = z.infer<typeof FileStudyStateSchema>;

const sourceFields = {
  sourceId: z.uuid(),
  /** Where it is on the web, or the name of a file that was sent. For a note it only tells it from the others. */
  address: z.string(),
  /** The agents that use it. Null is all of them. */
  externalAgentIds: z.array(z.string()).nullable(),
  /** Null until it is read for the first time. */
  lastCheckedAt: UtcInstantSchema.nullable(),
  /** What went wrong the last time, for whoever takes care of the source; null when nothing did. */
  lastError: z.string().nullable(),
  /** Whether a file that was sent is still to be read. Absent when the Knowledge Base does not say. */
  waits: z.boolean().optional(),
  /** Whether agents answer from it now, which a file still does while the one in its place is read. */
  hasText: z.boolean().optional(),
  /** Whether some of its current text came from a scanned page, a photo or an audio. Absent when it is not known. */
  scanned: z.boolean().optional(),
};

/** What a tenant's agents answer from: a site, a file or a note of the team. */
export const KnowledgeSourceSchema = z.strictObject({
  ...sourceFields,
  kind: z.enum(["SITE", "FILE", "NOTE"]),
  language: SourceLanguageSchema,
  /** Of a file that was sent, once the tenant had a study of everything. Absent when the file could not be read. */
  study: FileStudyStateSchema.optional(),
});
export type KnowledgeSource = z.infer<typeof KnowledgeSourceSchema>;

/** Those that were not removed, the oldest first. */
export const KnowledgeSourceListSchema = z.strictObject({ sources: z.array(KnowledgeSourceSchema) });
export type KnowledgeSourceList = z.infer<typeof KnowledgeSourceListSchema>;

export const ReceivedKnowledgeSourceListSchema = z.object({
  sources: z.array(z.object({
    ...sourceFields,
    kind: z.enum(["SITE", "FILE", "NOTE"]).or(UnknownValueSchema),
    language: SourceLanguageSchema.or(UnknownValueSchema),
    study: FileStudyStateSchema.or(UnknownValueSchema).optional(),
  })),
});
export type ReceivedKnowledgeSourceList = z.infer<typeof ReceivedKnowledgeSourceListSchema>;
