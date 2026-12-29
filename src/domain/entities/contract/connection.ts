import { z } from "zod";
import { OutboxEventNameSchema } from "./outbox-event.ts";
import { NameSchema, UnknownValueSchema, UtcInstantSchema } from "./values.ts";

const connectionId = z.uuidv7();
const keyId = z.uuidv7();

/** Where a connected app gets its notices. */
export const WebhookUrlSchema = z.url({ protocol: /^https$/u }).max(2_000);

/** How many days what was replaced goes on working beside the new one. */
export const DaysTogetherSchema = z.union([z.literal(1), z.literal(7), z.literal(30)]);
export type DaysTogether = z.infer<typeof DaysTogetherSchema>;

/** The last characters of a secret, to recognize it. */
const ending = z.string().min(1).max(8);

/** A key of a connected app, never with its secret. */
export const ApplicationKeySchema = z.strictObject({
  keyId,
  /** Null for a key that nobody named, such as the one that came with the registration. */
  name: NameSchema.nullable(),
  /** Null for a key that the Runtime did not create. */
  ending: ending.nullable(),
  createdAt: UtcInstantSchema,
  /** Precise to the minute. */
  lastUsedAt: UtcInstantSchema.nullable(),
  /** Set when another key replaced it. */
  endsAt: UtcInstantSchema.nullable(),
});
export type ApplicationKey = z.infer<typeof ApplicationKeySchema>;

const connectionFields = {
  connectionId,
  name: NameSchema,
  /** Whether it is the one that came with the agent, which begins with both choices on. */
  setup: z.boolean(),
  /**
   * Whether it hears what no app asked for, such as somebody who writes first, sees that work and may answer the
   * questions in it.
   */
  receivesUnrequested: z.boolean(),
  /** Whether it may register people and groups, change the settings and end all the work in progress. */
  changesAgent: z.boolean(),
  /** Null when the app fetches its notices. */
  webhookUrl: z.string().nullable(),
  /** What signs its notices. It comes with the first address, and stays when the address changes or is removed. */
  webhookSecret: z.strictObject({
    ending,
    /** Set while the one that it replaced also signs. */
    previousEndsAt: UtcInstantSchema.nullable(),
  }).nullable(),
  /** The notices that the address has not confirmed after at least one attempt. */
  failingNotices: z.strictObject({
    count: z.int().positive(),
    /** When the first of them was created. */
    since: UtcInstantSchema,
    /** The status that the address answered last; null when it gave no answer. */
    status: z.int().nullable(),
  }).nullable(),
  createdAt: UtcInstantSchema,
  /** When it last called with one of its keys, precise to the minute. */
  lastCallAt: UtcInstantSchema.nullable(),
  /** When its address last confirmed a notice. */
  lastDeliveredAt: UtcInstantSchema.nullable(),
};

/** An app connected to an agent. The agent is one for all of them: the same people, memory and number. */
export const ConnectionSchema = z.strictObject({
  ...connectionFields,
  /** The newest first, only the ones that still work. */
  keys: z.array(ApplicationKeySchema),
});
export type Connection = z.infer<typeof ConnectionSchema>;

/** The answer to a list of connections, in the order in which they were connected. */
export const ConnectionListSchema = z.strictObject({ connections: z.array(ConnectionSchema) });
export type ConnectionList = z.infer<typeof ConnectionListSchema>;

/** Connects an app, with its first key. Its name is its own among the apps of the agent, whatever the letter case. */
export const CreateConnectionSchema = z.strictObject({ name: NameSchema });
export type CreateConnection = z.infer<typeof CreateConnectionSchema>;

/**
 * Only what changes. A null address makes the app fetch its notices. The app of the setup and the agent have one name, so
 * renaming one renames the other.
 */
export const ChangeConnectionSchema = z.strictObject({
  connectionId,
  name: NameSchema.optional(),
  receivesUnrequested: z.boolean().optional(),
  changesAgent: z.boolean().optional(),
  webhookUrl: WebhookUrlSchema.nullable().optional(),
}).refine((change) => Object.keys(change).length > 1, "A change says what changes.");
export type ChangeConnection = z.infer<typeof ChangeConnectionSchema>;

/** Another key for the app. The earlier ones go on working. */
export const CreateKeySchema = z.strictObject({ connectionId, name: NameSchema });
export type CreateKey = z.infer<typeof CreateKeySchema>;

/** Creates a key with the same name, and gives the old one its end. Refused when the old one already has one. */
export const ReplaceKeySchema = z.strictObject({ connectionId, keyId, daysTogether: DaysTogetherSchema });
export type ReplaceKey = z.infer<typeof ReplaceKeySchema>;

/** The key stops at once. Work in progress goes on, because it belongs to the app. */
export const RevokeKeySchema = z.strictObject({ connectionId, keyId });
export type RevokeKey = z.infer<typeof RevokeKeySchema>;

/** Both secrets sign for these days. Refused while an older one still signs, so there are never three. */
export const ReplaceWebhookSecretSchema = z.strictObject({ connectionId, daysTogether: DaysTogetherSchema });
export type ReplaceWebhookSecret = z.infer<typeof ReplaceWebhookSecretSchema>;

/** A new key, whole. The Runtime gives it only in this answer and does not keep it. */
export const CreatedKeySchema = z.strictObject({
  /** To paste in a tool that takes a single key: it goes as the Bearer of the API, MCP and A2A. */
  key: z.string().min(1),
  /** The same key for whoever exchanges it for an access, following OAuth. */
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  connection: ConnectionSchema,
});
export type CreatedKey = z.infer<typeof CreatedKeySchema>;

/** The connection after a change, with the whole secret of its notices only in the answer that creates it. */
export const ChangedConnectionSchema = z.strictObject({
  webhookSecret: z.string().min(1).nullable(),
  connection: ConnectionSchema,
});
export type ChangedConnection = z.infer<typeof ChangedConnectionSchema>;

/** Sends CONNECTION_TRIED to the address of the app, now and only once. Refused when it has no address. */
export const TryConnectionSchema = z.strictObject({ connectionId });
export type TryConnection = z.infer<typeof TryConnectionSchema>;

/** What the address answered. */
export const TriedConnectionSchema = z.strictObject({
  /** Whether it confirmed the notice, as it does with any other. */
  delivered: z.boolean(),
  /** Null when it gave no answer. */
  status: z.int().nullable(),
});
export type TriedConnection = z.infer<typeof TriedConnectionSchema>;

/** A notice as whoever keeps the connection sees it: never with what was said. */
export const SentNoticeSchema = z.strictObject({
  eventId: z.uuidv7(),
  event: OutboxEventNameSchema,
  createdAt: UtcInstantSchema,
  /** Null while the address has not confirmed it, or when the app fetches its notices. */
  deliveredAt: UtcInstantSchema.nullable(),
  /**
   * Whom a notice that failed is about, by the name the person has now. Null for one that was delivered or that the app
   * fetches, for one about nobody, and for a person who has no name or was erased.
   */
  personName: z.string().nullable(),
});
export type SentNotice = z.infer<typeof SentNoticeSchema>;

/** The newest notices of one app. */
export const SentNoticeListSchema = z.strictObject({ notices: z.array(SentNoticeSchema).max(20) });
export type SentNoticeList = z.infer<typeof SentNoticeListSchema>;

const ReceivedApplicationKeySchema = z.object({
  keyId,
  name: z.string().nullable(),
  ending: z.string().nullable(),
  createdAt: UtcInstantSchema,
  lastUsedAt: UtcInstantSchema.nullable(),
  endsAt: UtcInstantSchema.nullable(),
});

export const ReceivedConnectionSchema = z.object({
  ...connectionFields,
  name: z.string(),
  webhookSecret: z.object({ ending: z.string(), previousEndsAt: UtcInstantSchema.nullable() }).nullable(),
  failingNotices: z.object({
    count: z.int().positive(),
    since: UtcInstantSchema,
    status: z.int().nullable(),
  }).nullable(),
  keys: z.array(ReceivedApplicationKeySchema),
});
export type ReceivedConnection = z.infer<typeof ReceivedConnectionSchema>;

export const ReceivedConnectionListSchema = z.object({ connections: z.array(ReceivedConnectionSchema) });
export type ReceivedConnectionList = z.infer<typeof ReceivedConnectionListSchema>;

export const ReceivedCreatedKeySchema = z.object({
  key: z.string(),
  clientId: z.string(),
  clientSecret: z.string(),
  connection: ReceivedConnectionSchema,
});
export type ReceivedCreatedKey = z.infer<typeof ReceivedCreatedKeySchema>;

export const ReceivedChangedConnectionSchema = z.object({
  webhookSecret: z.string().nullable(),
  connection: ReceivedConnectionSchema,
});
export type ReceivedChangedConnection = z.infer<typeof ReceivedChangedConnectionSchema>;

export const ReceivedTriedConnectionSchema = z.object({ delivered: z.boolean(), status: z.int().nullable() });
export type ReceivedTriedConnection = z.infer<typeof ReceivedTriedConnectionSchema>;

export const ReceivedSentNoticeListSchema = z.object({
  notices: z.array(z.object({
    eventId: z.uuidv7(),
    event: OutboxEventNameSchema.or(UnknownValueSchema),
    createdAt: UtcInstantSchema,
    deliveredAt: UtcInstantSchema.nullable(),
    personName: z.string().nullable(),
  })),
});
export type ReceivedSentNoticeList = z.infer<typeof ReceivedSentNoticeListSchema>;
