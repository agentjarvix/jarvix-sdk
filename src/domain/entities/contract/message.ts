import { z } from "zod";
import { GroupIdSchema } from "./group.ts";
import { KnownPersonSchema, ReceivedKnownPersonSchema } from "./person.ts";
import { ProposedActionSchema, ReceivedProposedActionSchema } from "./proposed-action.ts";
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

export const ContentKindSchema = z.enum([
  "TEXT",
  "IMAGE",
  "AUDIO",
  "FILE",
  "BUTTONS",
  "LIST",
  "CARD",
  "POLL",
  "SELECTION",
  "REACTION",
]);

const choiceFields = { id: z.string().min(1), label: z.string().min(1) };
/** An option of a message. Its id is what comes back when the person picks it. */
export const MessageChoiceSchema = z.strictObject(choiceFields);
export type MessageChoice = z.infer<typeof MessageChoiceSchema>;
const ReceivedMessageChoiceSchema = z.object(choiceFields);

const listRowFields = { ...choiceFields, description: z.string().optional() };
const ListSectionSchema = z.strictObject({
  title: z.string().min(1),
  rows: z.array(z.strictObject(listRowFields)).min(1),
});
const ReceivedListSectionSchema = z.object({
  title: z.string().min(1),
  rows: z.array(z.object(listRowFields)).min(1),
});

function hasDistinctIds(choices: readonly MessageChoice[]): boolean
{
  return new Set(choices.map(({ id }) => id)).size === choices.length;
}
const repeatedChoice = "The id of an option is unique in its message.";

const buttonsFields = {
  contentKind: z.literal("BUTTONS"),
  text: z.string().min(1),
  footer: z.string().optional(),
};
const listFields = {
  contentKind: z.literal("LIST"),
  title: z.string().min(1),
  description: z.string().min(1),
  /** What the button that opens the list says. */
  openingLabel: z.string().min(1),
  footer: z.string().optional(),
};
const cardFields = {
  contentKind: z.literal("CARD"),
  text: z.string().min(1),
  footer: z.string().optional(),
};
const pollFields = {
  contentKind: z.literal("POLL"),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).min(1),
  /** How many options a person may pick. */
  selectionCount: z.int().positive(),
};
/** What the person picked among the buttons, the list or the card of a message. */
const selectionFields = {
  contentKind: z.literal("SELECTION"),
  /** The message that offered the option. */
  messageId: z.uuidv7(),
  optionId: z.string().min(1),
  label: z.string().min(1).optional(),
};
const reactionFields = {
  contentKind: z.literal("REACTION"),
  /** The message that it is about. */
  messageId: z.uuidv7(),
  /** Empty when the reaction was taken back. */
  emoji: z.string(),
};

/**
 * Every text is plain, never HTML, and keeps its line breaks. The agent marks its own as a chat does: `*emphasis*`, with
 * one asterisk, and lists whose lines begin with `- ` or `1. `. What a person wrote is as they wrote it.
 */
export const MessageContentSchema = z.discriminatedUnion("contentKind", [
  z.strictObject({
    contentKind: z.literal("TEXT"),
    text: z.string().min(1),
    /** What the agent proposes with this text, for the person to accept on a page of the application. */
    action: ProposedActionSchema.optional(),
  }),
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
  z.strictObject({ ...buttonsFields, choices: z.array(MessageChoiceSchema).min(1) })
    .refine(({ choices }) => hasDistinctIds(choices), repeatedChoice),
  z.strictObject({ ...listFields, sections: z.array(ListSectionSchema).min(1) })
    .refine(({ sections }) => hasDistinctIds(sections.flatMap(({ rows }) => rows)), repeatedChoice),
  z.strictObject({ ...cardFields, image: StoredFileSchema, choices: z.array(MessageChoiceSchema).min(1) })
    .refine(({ choices }) => hasDistinctIds(choices), repeatedChoice),
  z.strictObject(pollFields)
    .refine(
      ({ options, selectionCount }) => selectionCount <= options.length,
      "There are fewer options to pick.",
    ),
  z.strictObject(selectionFields),
  z.strictObject(reactionFields),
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
    z.object({
      contentKind: z.literal("TEXT"),
      text: z.string().min(1),
      /** Left out when this version of the SDK cannot read all of it: nobody accepts what they cannot see whole. */
      action: ReceivedProposedActionSchema.optional().catch(undefined),
    }),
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
    z.object({ ...buttonsFields, choices: z.array(ReceivedMessageChoiceSchema).min(1) }),
    z.object({ ...listFields, sections: z.array(ReceivedListSectionSchema).min(1) }),
    z.object({
      ...cardFields,
      image: ReceivedStoredFileSchema,
      choices: z.array(ReceivedMessageChoiceSchema).min(1),
    }),
    z.object(pollFields),
    z.object(selectionFields),
    z.object(reactionFields),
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
