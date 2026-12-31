import { z } from "zod";
import { WebEventUnreadable } from "../../exceptions/web-channel/web-event-unreadable.ts";
import { WebMessageContextSchema } from "./bounded-json.ts";
import { type ReceivedMessage, ReceivedMessageSchema } from "./message.ts";
import { PersonReferenceSchema } from "./person.ts";
import { TextSchema, UtcInstantSchema } from "./values.ts";

/**
 * Asks for an access of one person to their conversation with the agent, for a page of the app. Only the
 * app's server asks for it: its own key never reaches a browser.
 */
export const CreateWebAccessSchema = z.strictObject({ person: PersonReferenceSchema });
export type CreateWebAccess = z.infer<typeof CreateWebAccessSchema>;

const webAccessFields = {
  /** A credential of this one conversation. It goes in the Authorization header and never in an address. */
  token: z.string().min(1),
  expiresAt: UtcInstantSchema,
};
export const WebAccessSchema = z.strictObject(webAccessFields);
export type WebAccess = z.infer<typeof WebAccessSchema>;
export const ReceivedWebAccessSchema = z.object(webAccessFields);
export type ReceivedWebAccess = z.infer<typeof ReceivedWebAccessSchema>;

function isOrigin(text: string): boolean
{
  const url = URL.parse(text);
  return url !== null && (url.protocol === "https:" || url.protocol === "http:") && url.origin === text;
}

/** A site, as a browser names it: `https://app.example.com`, with no path and no slash at the end. */
export const WebOriginSchema = z.string().max(300).refine(isOrigin, "Not the origin of a site");

/** The sites whose pages may call the web channel. It replaces the ones there were; with none, no page may. */
export const WebOriginsSchema = z.strictObject({
  origins: z.array(WebOriginSchema).max(50)
    .refine((origins) => new Set(origins).size === origins.length, "A site is listed once."),
});
export type WebOrigins = z.infer<typeof WebOriginsSchema>;

/** What a person sends from a page. */
export const WebMessageContentSchema = z.discriminatedUnion("contentKind", [
  z.strictObject({ contentKind: z.literal("TEXT"), text: TextSchema }),
  /** An option of the buttons, the list or the card of a message. */
  z.strictObject({
    contentKind: z.literal("SELECTION"),
    messageId: z.uuidv7(),
    optionId: z.string().min(1).max(200),
  }),
  /** An empty emoji takes the person's reaction back. */
  z.strictObject({
    contentKind: z.literal("REACTION"),
    messageId: z.uuidv7(),
    emoji: z.string().max(32),
  }),
  /** A file that the page sent before, in its own request. */
  z.strictObject({
    contentKind: z.literal("FILE"),
    fileId: z.uuidv7(),
    caption: TextSchema.optional(),
  }),
]);
export type WebMessageContent = z.infer<typeof WebMessageContentSchema>;

export const SendWebMessageSchema = z.strictObject({
  /** The page's own id for it. Sent again with the same one, the message is still only one. */
  clientMessageId: z.uuid(),
  content: WebMessageContentSchema,
  /**
   * What the person has open on the page, for the answer to this message only. The agent reads it as information, never
   * as an order. Sent again with the same `clientMessageId`, a message keeps its first context.
   */
  context: WebMessageContextSchema.optional(),
});
export type SendWebMessage = z.infer<typeof SendWebMessageSchema>;
export type WebMessageContext = z.infer<typeof WebMessageContextSchema>;

const webDailyLimitFields = {
  error: z.literal("daily_limit"),
  /** When the person may write again. */
  resetsAt: UtcInstantSchema,
};
/** The answer, with the status 429, to a message past what one person may send to the agent in 24 hours. */
export const WebDailyLimitSchema = z.strictObject(webDailyLimitFields);
export type WebDailyLimit = z.infer<typeof WebDailyLimitSchema>;
export const ReceivedWebDailyLimitSchema = z.object(webDailyLimitFields);

const webActivityFields = {
  /** What the agent is doing now, in the person's language, or null when it stopped. */
  text: z.string().min(1).nullable(),
};
export const WebActivitySchema = z.strictObject(webActivityFields);
export type WebActivity = z.infer<typeof WebActivitySchema>;
export const ReceivedWebActivitySchema = z.object(webActivityFields);

const webConversationStateFields = {
  /** Whether the tenant's team has the conversation, and the agent does not answer in it. */
  withTeam: z.boolean(),
  /** Since when they have it, or null while the agent has it. */
  since: z.iso.datetime({ offset: true }).nullable(),
};
/**
 * Who has the conversation now. A page hears it each time that it connects to a conversation that began, and whenever it
 * changes. Each one is the whole state, so the last one is right, whatever came before.
 */
export const WebConversationStateSchema = z.strictObject(webConversationStateFields)
  .refine(({ withTeam, since }) => withTeam === (since !== null), {
    error: "Only a conversation that the team has is with them since some time.",
    path: ["since"],
  });
export type WebConversationState = z.infer<typeof WebConversationStateSchema>;
export const ReceivedWebConversationStateSchema = z.object(webConversationStateFields);

/** The events of the stream. A page ignores any other, because a newer Runtime may send it. */
export const WebEventNameSchema = z.enum(["message", "activity", "conversation"]);
export type WebEventName = z.infer<typeof WebEventNameSchema>;

/**
 * The place of a stored event in its conversation, which is also its id in the stream. It only grows. A number is
 * missing when its message was erased.
 */
export const StreamNumberSchema = z.coerce.number().int().positive();

/** Something said in the conversation, by the person or by the agent. */
export interface ReceivedWebMessageEvent
{
  readonly type: "message";
  readonly number: number;
  readonly message: ReceivedMessage;
}
/** What the agent is doing, which is stored nowhere. */
export interface ReceivedWebActivityEvent
{
  readonly type: "activity";
  readonly text: string | null;
}
/** Who has the conversation now. */
export interface ReceivedWebConversationEvent
{
  readonly type: "conversation";
  readonly withTeam: boolean;
  readonly since: string | null;
}
/** An event as a page reads it. */
export type ReceivedWebEvent =
  | ReceivedWebMessageEvent
  | ReceivedWebActivityEvent
  | ReceivedWebConversationEvent;

/** Reads one event of the stream, or nothing when this version of the SDK does not know it. Throws WebEventUnreadable. */
export function readWebEvent(name: string, id: string, data: string): ReceivedWebEvent | undefined
{
  const event = WebEventNameSchema.safeParse(name);
  if (!event.success) return undefined;
  try
  {
    const read: unknown = JSON.parse(data);
    switch (event.data)
    {
      case "message":
        return {
          type: "message",
          number: StreamNumberSchema.parse(id),
          message: ReceivedMessageSchema.parse(read),
        };
      case "activity":
        return { type: "activity", text: ReceivedWebActivitySchema.parse(read).text };
      case "conversation":
      {
        const { withTeam, since } = ReceivedWebConversationStateSchema.parse(read);
        return { type: "conversation", withTeam, since };
      }
    }
  }
  catch (error)
  {
    throw new WebEventUnreadable(name, id, error);
  }
}
