import { z } from "zod";
import { ResultSchemaSchema } from "./bounded-json.ts";
import { SettingsByCapabilitySchema } from "./capability-settings.ts";
import { GroupIdSchema, RequestGroupSchema } from "./group.ts";
import { hasDistinctPeople, PersonReferenceSchema, PersonSchema } from "./person.ts";
import {
  AnswerMinutesSchema,
  ExternalIdSchema,
  InstantSchema,
  LocaleSchema,
  LongTextSchema,
  NameSchema,
  ShortTextSchema,
  TextSchema,
} from "./values.ts";

/** An action the application offers. One that does not say it is free needs an OK. */
export const ActionSchema = z.strictObject({
  name: NameSchema,
  description: ShortTextSchema,
  approval: z.enum(["FREE", "REQUIRED"]).default("REQUIRED"),
  /** Who gives the OK. Without one, the tenant's requirement, the request's approver or whom the work is done for. */
  approver: PersonReferenceSchema.optional(),
});
export type Action = z.infer<typeof ActionSchema>;

/** A file for the Runtime to send, already stored: its contents never travel in a request. */
export const RequestFileSchema = z.strictObject({
  fileId: z.uuidv7(),
  caption: ShortTextSchema.optional(),
});
export type RequestFile = z.infer<typeof RequestFileSchema>;

export const UrgencySchema = z.enum(["LOW", "NORMAL", "HIGH", "EMERGENCY"]);
export type Urgency = z.infer<typeof UrgencySchema>;

interface TimedRequest
{
  readonly urgency?: Urgency | undefined;
  readonly validOutsideHours?: boolean | undefined;
}

/** Only an urgent request lets the Runtime write first outside the tenant's hours. */
function respectsHours(request: TimedRequest): boolean
{
  return request.validOutsideHours !== true || request.urgency === undefined
    || request.urgency === "HIGH" || request.urgency === "EMERGENCY";
}

const outsideHoursError = {
  path: ["validOutsideHours"],
  error: "Only a request of HIGH or EMERGENCY urgency is valid outside the hours.",
};

const PeopleSchema = z.array(PersonSchema).max(100).refine(hasDistinctPeople, "A person is listed once.");
const GroupsSchema = z.array(RequestGroupSchema).max(20).refine(
  (groups) => new Set(groups.map((group) => group.groupId)).size === groups.length,
  "A group is listed once.",
);
const CapabilityNamesSchema = z.array(NameSchema).max(100);
const ActionsSchema = z.array(ActionSchema).max(50).refine(
  (actions) => new Set(actions.map((action) => action.name)).size === actions.length,
  "An action is offered once.",
);
const FilesSchema = z.array(RequestFileSchema).max(20);

/** The group whose memory keeps the answer to what a request asks one of its members in private. */
export const AnswersBelongToSchema = z.strictObject({ groupId: GroupIdSchema });
export type AnswersBelongTo = z.infer<typeof AnswersBelongToSchema>;

/** The same text in each language that it may go out in. */
const TextsByLocaleSchema = z.record(LocaleSchema, TextSchema).refine(
  (texts) =>
  {
    const { length } = Object.keys(texts);
    return length >= 1 && length <= 10;
  },
  "A message has its text in 1 to 10 languages.",
);

const sharedFields = {
  externalTenantId: ExternalIdSchema,
  /** Sent again, it is the same request and the first one stands. A change goes through ChangeRequest. */
  externalRequestId: ExternalIdSchema,
  urgency: UrgencySchema.default("NORMAL"),
  /** Whether the Runtime may write first outside the tenant's hours; only with HIGH or EMERGENCY. */
  validOutsideHours: z.boolean().default(false),
};

const requestFields = {
  ...sharedFields,
  /** What the work needs to know. */
  context: LongTextSchema.optional(),
  /** Whom to talk with. The order means nothing: the Runtime talks to maximumActiveContacts of them at a time. */
  people: PeopleSchema.optional(),
  groups: GroupsSchema.optional(),
  /** For whom the work is done; without it, the work is the application's own. */
  onBehalfOf: PersonSchema.optional(),
  /** Who gives the OKs of this work that name nobody else; without it, whom the work is done for. */
  approver: PersonReferenceSchema.optional(),
  /** The only capabilities to use, among the ones the tenant turned on; without it, all of them. */
  capabilities: CapabilityNamesSchema.optional(),
  /** What this request changes in the settings of a capability. */
  capabilitySettings: SettingsByCapabilitySchema.optional(),
  deadline: InstantSchema.optional(),
  /** Without it, the tenant's applies. */
  applicationAnswerMinutes: AnswerMinutesSchema.optional(),
  /** Whether the application confirms that the objective is finished; otherwise the Runtime's conclusion stands. */
  needsApplicationConfirmation: z.boolean().default(false),
  resultSchema: ResultSchemaSchema.optional(),
  actions: ActionsSchema.optional(),
  files: FilesSchema.optional(),
};

const goalFields = {
  goal: TextSchema,
  ...requestFields,
  /**
   * Keeps the person's answer to what this request asks as the memory of a group they are in, and not as their own. It
   * holds for one message, the one that answers, and only while the person is a member; anything else stays theirs.
   */
  answersBelongTo: AnswersBelongToSchema.optional(),
};

interface MessageRecipient
{
  readonly person?: unknown;
  readonly groupId?: unknown;
}

function hasOneRecipient({ person, groupId }: MessageRecipient): boolean
{
  return (person === undefined) !== (groupId === undefined);
}

/**
 * What an application sends to the Runtime: an objective, a single conversation, a fact that a capability reacts to, or
 * a message that goes out word for word, once, in the person's private chat or in the group.
 */
export const RequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("OBJECTIVE"), ...goalFields }),
  z.strictObject({ kind: z.literal("CONVERSATION"), ...goalFields }),
  z.strictObject({ kind: z.literal("FACT"), fact: TextSchema, ...requestFields }),
  z.strictObject({
    kind: z.literal("MESSAGE"),
    ...sharedFields,
    /** Whom it goes to, in private. */
    person: PersonReferenceSchema.optional(),
    /** The group it goes to, for everyone there to read. */
    groupId: GroupIdSchema.optional(),
    /** The one that goes out is in the language of the conversation; without it, the one in the tenant's. */
    texts: TextsByLocaleSchema,
  }).refine(hasOneRecipient, "A message goes to one person or to one group."),
]).refine(respectsHours, outsideHoursError);
/** A request as the Runtime reads it, with the defaults filled in. */
export type Request = z.infer<typeof RequestSchema>;
/** A request as an application writes it. */
export type RequestInput = z.input<typeof RequestSchema>;

/**
 * Only what changes in a request in progress. A list replaces the earlier one, and null removes the field. The
 * request that results follows the rules of Request, such as the urgency of what is valid outside the hours.
 */
export const ChangeRequestSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  externalRequestId: ExternalIdSchema,
  goal: TextSchema.optional(),
  fact: TextSchema.optional(),
  context: LongTextSchema.nullable().optional(),
  people: PeopleSchema.optional(),
  groups: GroupsSchema.optional(),
  approver: PersonReferenceSchema.nullable().optional(),
  capabilities: CapabilityNamesSchema.nullable().optional(),
  capabilitySettings: SettingsByCapabilitySchema.optional(),
  urgency: UrgencySchema.optional(),
  deadline: InstantSchema.nullable().optional(),
  applicationAnswerMinutes: AnswerMinutesSchema.nullable().optional(),
  validOutsideHours: z.boolean().optional(),
  needsApplicationConfirmation: z.boolean().optional(),
  resultSchema: ResultSchemaSchema.nullable().optional(),
  actions: ActionsSchema.optional(),
  files: FilesSchema.optional(),
}).refine((change) => Object.keys(change).length > 2, "A change says what changes.")
  .refine((change) => change.goal === undefined || change.fact === undefined, {
    path: ["fact"],
    error: "A request has a goal or a fact.",
  }).refine(respectsHours, outsideHoursError);
export type ChangeRequest = z.infer<typeof ChangeRequestSchema>;
export type ChangeRequestInput = z.input<typeof ChangeRequestSchema>;

/** Whoever was already contacted gets a short message saying that it is no longer needed. */
export const CancelRequestSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  externalRequestId: ExternalIdSchema,
  reason: ShortTextSchema.optional(),
});
export type CancelRequest = z.infer<typeof CancelRequestSchema>;
