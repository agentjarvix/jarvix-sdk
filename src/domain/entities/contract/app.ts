import { z } from "zod";
import { OutboxEventNameSchema } from "./outbox-event.ts";
import { ExternalIdSchema, NameSchema, UnknownValueSchema, UtcInstantSchema } from "./values.ts";

const appId = z.uuidv7();
const keyId = z.uuidv7();

/** Where a connected app gets its notices. */
export const WebhookUrlSchema = z.url({ protocol: /^https$/u }).max(2_000);

/** How many days what was replaced goes on working beside the new one. */
export const DaysTogetherSchema = z.union([z.literal(1), z.literal(7), z.literal(30)]);
export type DaysTogether = z.infer<typeof DaysTogetherSchema>;

/** The last characters of a secret, to recognize it. */
const ending = z.string().min(1).max(8);

/** A key of a connected app, never with its secret. */
export const AppKeySchema = z.strictObject({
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
export type AppKey = z.infer<typeof AppKeySchema>;

const grantFields = {
  /**
   * Whether it hears what no app asked for, such as somebody who writes first, sees that work and may answer the
   * questions in it.
   */
  receivesUnrequested: z.boolean(),
  /** Whether it may register people and groups, change the settings and end all the work in progress. */
  changesAgent: z.boolean(),
};

/** An agent of the tenant that the app may call, and what it may do there. It reaches no agent without one. */
export const AppGrantSchema = z.strictObject({ externalAgentId: ExternalIdSchema, ...grantFields });
export type AppGrant = z.infer<typeof AppGrantSchema>;

const appFields = {
  appId,
  name: NameSchema,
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

/**
 * An app connected to a tenant. Each agent that it may call is one for all the apps: the same people, memory and number.
 */
export const AppSchema = z.strictObject({
  ...appFields,
  grants: z.array(AppGrantSchema),
  /** The newest first, only the ones that still work. */
  keys: z.array(AppKeySchema),
});
export type App = z.infer<typeof AppSchema>;

/** The answer to a list of apps, in the order in which they were connected. */
export const AppListSchema = z.strictObject({ apps: z.array(AppSchema) });
export type AppList = z.infer<typeof AppListSchema>;

const externalTenantId = ExternalIdSchema;
const appReference = { externalTenantId, appId };

/** Connects an app, with its first key. Its name is its own among the apps of the tenant, whatever the letter case. */
export const CreateAppSchema = z.strictObject({
  externalTenantId,
  name: NameSchema,
  /** The agents that it may call from the start. Without them it reaches none, until PutAppGrant. */
  grants: z.array(AppGrantSchema).max(50)
    .refine(
      (grants) => new Set(grants.map((grant) => grant.externalAgentId)).size === grants.length,
      "An agent is listed once.",
    ).optional(),
});
export type CreateApp = z.infer<typeof CreateAppSchema>;

/** Only what changes. A null address makes the app fetch its notices. */
export const ChangeAppSchema = z.strictObject({
  ...appReference,
  name: NameSchema.optional(),
  webhookUrl: WebhookUrlSchema.nullable().optional(),
}).refine((change) => Object.keys(change).length > 2, "A change says what changes.");
export type ChangeApp = z.infer<typeof ChangeAppSchema>;

/** Lets the app call an agent of the tenant, or changes what it may do there. */
export const PutAppGrantSchema = z.strictObject({
  ...appReference,
  externalAgentId: ExternalIdSchema,
  ...grantFields,
});
export type PutAppGrant = z.infer<typeof PutAppGrantSchema>;

/** The app no longer reaches the agent. */
export const RemoveAppGrantSchema = z.strictObject({ ...appReference, externalAgentId: ExternalIdSchema });
export type RemoveAppGrant = z.infer<typeof RemoveAppGrantSchema>;

/** Another key for the app. The earlier ones go on working. */
export const CreateKeySchema = z.strictObject({ ...appReference, name: NameSchema });
export type CreateKey = z.infer<typeof CreateKeySchema>;

/** Creates a key with the same name, and gives the old one its end. Refused when the old one already has one. */
export const ReplaceKeySchema = z.strictObject({ ...appReference, keyId, daysTogether: DaysTogetherSchema });
export type ReplaceKey = z.infer<typeof ReplaceKeySchema>;

/** The key stops at once. Work in progress goes on, because it belongs to the app. */
export const RevokeKeySchema = z.strictObject({ ...appReference, keyId });
export type RevokeKey = z.infer<typeof RevokeKeySchema>;

/** Both secrets sign for these days. Refused while an older one still signs, so there are never three. */
export const ReplaceWebhookSecretSchema = z.strictObject({
  ...appReference,
  daysTogether: DaysTogetherSchema,
});
export type ReplaceWebhookSecret = z.infer<typeof ReplaceWebhookSecretSchema>;

/** A new key, whole. The Runtime gives it only in this answer and does not keep it. */
export const CreatedKeySchema = z.strictObject({
  /** To paste in a tool that takes a single key: it goes as the Bearer of the API, MCP and A2A. */
  key: z.string().min(1),
  /** The same key for whoever exchanges it for an access, following OAuth. */
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  app: AppSchema,
});
export type CreatedKey = z.infer<typeof CreatedKeySchema>;

/** The app after a change, with the whole secret of its notices only in the answer that creates it. */
export const ChangedAppSchema = z.strictObject({
  webhookSecret: z.string().min(1).nullable(),
  app: AppSchema,
});
export type ChangedApp = z.infer<typeof ChangedAppSchema>;

/** Sends APP_TRIED to the address of the app, now and only once. Refused when it has no address. */
export const TryAppSchema = z.strictObject({ ...appReference });
export type TryApp = z.infer<typeof TryAppSchema>;

/** What the address answered. */
export const TriedAppSchema = z.strictObject({
  /** Whether it confirmed the notice, as it does with any other. */
  delivered: z.boolean(),
  /** Null when it gave no answer. */
  status: z.int().nullable(),
});
export type TriedApp = z.infer<typeof TriedAppSchema>;

/** A notice as whoever keeps the app sees it: never with what was said. */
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

const ReceivedAppKeySchema = z.object({
  keyId,
  name: z.string().nullable(),
  ending: z.string().nullable(),
  createdAt: UtcInstantSchema,
  lastUsedAt: UtcInstantSchema.nullable(),
  endsAt: UtcInstantSchema.nullable(),
});

export const ReceivedAppSchema = z.object({
  ...appFields,
  name: z.string(),
  webhookSecret: z.object({ ending: z.string(), previousEndsAt: UtcInstantSchema.nullable() }).nullable(),
  failingNotices: z.object({
    count: z.int().positive(),
    since: UtcInstantSchema,
    status: z.int().nullable(),
  }).nullable(),
  grants: z.array(z.object({ externalAgentId: z.string(), ...grantFields })),
  keys: z.array(ReceivedAppKeySchema),
});
export type ReceivedApp = z.infer<typeof ReceivedAppSchema>;

export const ReceivedAppListSchema = z.object({ apps: z.array(ReceivedAppSchema) });
export type ReceivedAppList = z.infer<typeof ReceivedAppListSchema>;

export const ReceivedCreatedKeySchema = z.object({
  key: z.string(),
  clientId: z.string(),
  clientSecret: z.string(),
  app: ReceivedAppSchema,
});
export type ReceivedCreatedKey = z.infer<typeof ReceivedCreatedKeySchema>;

export const ReceivedChangedAppSchema = z.object({
  webhookSecret: z.string().nullable(),
  app: ReceivedAppSchema,
});
export type ReceivedChangedApp = z.infer<typeof ReceivedChangedAppSchema>;

export const ReceivedTriedAppSchema = z.object({ delivered: z.boolean(), status: z.int().nullable() });
export type ReceivedTriedApp = z.infer<typeof ReceivedTriedAppSchema>;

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
