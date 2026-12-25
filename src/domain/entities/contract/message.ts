import { z } from "zod";
import { GroupIdSchema } from "./group.ts";
import { KnownPersonSchema, ReceivedKnownPersonSchema } from "./person.ts";
import { UnknownValueSchema, UtcInstantSchema } from "./values.ts";

const storedFileFields = {
  fileId: z.uuidv7(),
  contentType: z.string().min(1),
  byteSize: z.int().nonnegative(),
  fileName: z.string().min(1).optional(),
};

/** A stored file by its id, never its contents or where it is stored. */
export const StoredFileSchema = z.strictObject(storedFileFields);
export type StoredFile = z.infer<typeof StoredFileSchema>;

export const ReceivedStoredFileSchema = z.object(storedFileFields);
export type ReceivedStoredFile = z.infer<typeof ReceivedStoredFileSchema>;

export const ContentKindSchema = z.enum(["TEXT", "IMAGE", "AUDIO", "FILE"]);

export const MessageContentSchema = z.discriminatedUnion("contentKind", [
  z.strictObject({ contentKind: z.literal("TEXT"), text: z.string().min(1) }),
  z.strictObject({
    contentKind: z.literal("IMAGE"),
    file: StoredFileSchema,
    caption: z.string().optional(),
  }),
  z.strictObject({ contentKind: z.literal("AUDIO"), file: StoredFileSchema }),
  z.strictObject({
    contentKind: z.literal("FILE"),
    file: StoredFileSchema,
    caption: z.string().optional(),
  }),
]);
export type MessageContent = z.infer<typeof MessageContentSchema>;

/** Content of a kind that the Runtime started sending after this version of the SDK. */
const UnknownContentSchema = z.object({
  contentKind: z.string().refine((kind) => !ContentKindSchema.safeParse(kind).success).pipe(
    UnknownValueSchema,
  ),
});

export const ReceivedMessageContentSchema = z.union([
  z.discriminatedUnion("contentKind", [
    z.object({ contentKind: z.literal("TEXT"), text: z.string().min(1) }),
    z.object({
      contentKind: z.literal("IMAGE"),
      file: ReceivedStoredFileSchema,
      caption: z.string().optional(),
    }),
    z.object({ contentKind: z.literal("AUDIO"), file: ReceivedStoredFileSchema }),
    z.object({
      contentKind: z.literal("FILE"),
      file: ReceivedStoredFileSchema,
      caption: z.string().optional(),
    }),
  ]),
  UnknownContentSchema,
]);
export type ReceivedMessageContent = z.infer<typeof ReceivedMessageContentSchema>;

export const MessageDirectionSchema = z.enum(["INBOUND", "OUTBOUND"]);

const messageFields = {
  /** The group where it was said; null in a private conversation. */
  groupId: GroupIdSchema.nullable(),
  messageId: z.uuidv7(),
  occurredAt: UtcInstantSchema,
};

/** A message between the Runtime and a person, as the Runtime sends it to the application. */
export const MessageSchema = z.strictObject({
  ...messageFields,
  /** Whom the Runtime wrote to or heard from; null when it wrote to a group. */
  person: KnownPersonSchema.nullable(),
  direction: MessageDirectionSchema,
  content: MessageContentSchema,
});
export type Message = z.infer<typeof MessageSchema>;

export const ReceivedMessageSchema = z.object({
  ...messageFields,
  person: ReceivedKnownPersonSchema.nullable(),
  direction: MessageDirectionSchema.or(UnknownValueSchema),
  content: ReceivedMessageContentSchema,
});
export type ReceivedMessage = z.infer<typeof ReceivedMessageSchema>;
