import { z } from "zod";
import { TenantCapabilitiesSchema } from "./capability-settings.ts";
import { AddressSchema, hasDistinctPeople, PersonReferenceSchema, PersonSchema } from "./person.ts";
import {
  AnswerMinutesSchema,
  ExternalIdSchema,
  LocaleSchema,
  NameSchema,
  ShortTextSchema,
  TextSchema,
  TimeZoneSchema,
} from "./values.ts";

/** A period of the week in the tenant's time zone; weekdays go from 1, Monday, to 7, Sunday. */
export const ContactHoursSchema = z.strictObject({
  weekdays: z.array(z.int().min(1).max(7)).min(1).max(7),
  start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u),
  end: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/u),
}).refine((hours) => hours.start < hours.end, { path: ["end"], error: "The hours end after they start." });
export type ContactHours = z.infer<typeof ContactHoursSchema>;

/** How the agent presents itself and speaks. A field left out follows the application, and then the neutral default. */
export const PersonalitySchema = z.strictObject({
  name: NameSchema.optional(),
  tone: ShortTextSchema.optional(),
  personality: ShortTextSchema.optional(),
  /** Whether it says that it is a virtual assistant. */
  disclosesVirtualAssistant: z.boolean().optional(),
  /** What it does with a subject outside its work. */
  otherSubjects: ShortTextSchema.optional(),
  /** What it is there to do. */
  does: TextSchema.optional(),
  /** What it is told not to do. It guides the model; what can never happen needs a capability's limit or an OK. */
  doesNot: TextSchema.optional(),
});
export type Personality = z.infer<typeof PersonalitySchema>;

/** An action that needs an OK in this tenant, even when the application leaves it free. */
export const ApprovalRequirementSchema = z.strictObject({
  action: NameSchema,
  /** Who gives the OK. */
  approver: PersonReferenceSchema,
});
export type ApprovalRequirement = z.infer<typeof ApprovalRequirementSchema>;

export const ApprovalRequirementsSchema = z.array(ApprovalRequirementSchema).max(50);

export const TeamSchema = z.array(PersonSchema).max(50).refine(hasDistinctPeople, "A person is listed once.");

export const RetentionDaysSchema = z.int().positive();

/** How many people the Runtime talks to at the same time for one work. */
export const MaximumActiveContactsSchema = z.int().positive();

/** Who decides in work opened in a group, when nobody is named: only the member who asked, or any member. */
export const GroupWorkDecidedBySchema = z.enum(["REQUESTER", "ANY_MEMBER"]);

/**
 * When the Runtime speaks in a group without being called: about the work in progress there, or whenever it is certain
 * that it helps.
 */
export const GroupSpeaksBySelfSchema = z.enum(["WORK_IN_PROGRESS", "CAN_HELP"]);

export const GroupSpeaksBySelfListSchema = z.array(GroupSpeaksBySelfSchema).max(2)
  .refine((reasons) => new Set(reasons).size === reasons.length, "Each reason is listed once.");

/** What the Runtime never keeps in its memory, each one in plain words, such as "anything clinical". */
export const MemoryExcludedSubjectsSchema = z.array(ShortTextSchema).max(20);

/** The people who may see the data of the whole tenant, and not only their own. */
export const TenantDataPeopleSchema = z.array(PersonReferenceSchema).max(50)
  .refine(hasDistinctPeople, "A person is listed once.");

/**
 * Whom the agent answers in a private conversation: anyone; only whom the application named, by the team, the tenant's
 * data or the list of numbers; or also whom the application registered. Whoever is part of open work always gets an
 * answer. In a group, any member who calls it does.
 */
export const AnswersSchema = z.enum(["ANYONE", "NAMED", "REGISTERED"]);
export type Answers = z.infer<typeof AnswersSchema>;

/**
 * When the team answers and the agent steps aside, in the tenant's time zone, groups included. It then finishes the
 * conversations it had started, and starts no other.
 */
export const TeamHoursSchema = z.array(ContactHoursSchema).min(1).max(50);

/**
 * Where the agent sends a person whose question the documents do not answer: to the tenant's team, which needs the
 * capability human-handover on, to a telephone or to a page.
 */
export const NotFoundPlaceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("TEAM") }),
  z.strictObject({
    kind: z.literal("PHONE"),
    /** With the country code. The person reads it as it is written here. */
    number: z.string().max(40).regex(/^\+[1-9](?:[ ()-]*\d){6,14}$/u),
  }),
  z.strictObject({ kind: z.literal("LINK"), url: z.url({ protocol: /^https?$/u }).max(2_000) }),
]);
export type NotFoundPlace = z.infer<typeof NotFoundPlaceSchema>;

/** Numbers that the agent answers, besides the people that the application named. */
export const AnsweredNumbersSchema = z.array(AddressSchema)
  .refine(
    (numbers) => new Set(numbers.map(({ address }) => address)).size === numbers.length,
    "A number is listed once.",
  );

/**
 * The most that the models may cost for a tenant, in US dollars, from its first day and with no period. Null is no
 * maximum.
 */
export const SpendingLimitSchema = z.number().nonnegative().max(1_000_000);

interface WhomItAnswers
{
  readonly answers?: Answers | null | undefined;
  readonly answersStrangers?: boolean | null | undefined;
}

function saysWhomOnce({ answers, answersStrangers }: WhomItAnswers): boolean
{
  return answers === undefined || answersStrangers === undefined;
}

const saidTwice = { path: ["answersStrangers"], error: "Whom it answers is said once, by answers." };

export const TenantStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);

/** What every tenant has. */
export const requiredTenantFields = {
  name: NameSchema,
  /** When the Runtime may write first. */
  contactHours: z.array(ContactHoursSchema).min(1).max(50),
  timeZone: TimeZoneSchema,
  locale: LocaleSchema,
};

/** Everything an application says about one of its tenants. */
export const TenantSettingsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...requiredTenantFields,
  personality: PersonalitySchema.optional(),
  /** Without it, conversations and memories are kept until someone asks to erase them. */
  retentionDays: RetentionDaysSchema.optional(),
  approvalRequirements: ApprovalRequirementsSchema.optional(),
  applicationAnswerMinutes: AnswerMinutesSchema.default(30),
  maximumActiveContacts: MaximumActiveContactsSchema.default(3),
  /** Whom the Runtime asks, in this order, when the application does not answer a question. */
  team: TeamSchema.optional(),
  /** Whether the Runtime takes part in groups. While it is off, every group is as if it were blocked. */
  groupsEnabled: z.boolean().default(false),
  /** Being called always gets an answer; an empty list is only that. */
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema.default(["WORK_IN_PROGRESS"]),
  /** Whose word changes the objective or gives an OK there. */
  groupWorkDecidedBy: GroupWorkDecidedBySchema.default("REQUESTER"),
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema.default([]),
  /**
   * Whether the agent takes on work. While it is off, work in progress is finished, a request for new work is refused
   * with 409 `work_disabled`, and a MESSAGE still goes out.
   */
  workEnabled: z.boolean().default(true),
  /**
   * Whether the agent remembers people. While it is off, it uses nothing that it knows of them and learns nothing: what
   * it knew is used again once it is on, and what was said meanwhile is not learned later.
   */
  memoryEnabled: z.boolean().default(true),
  /** The Runtime tells a service so with `x-jarvix-tenant-access`, only in a private conversation with one of them. */
  tenantDataPeople: TenantDataPeopleSchema.default([]),
  /**
   * Whether the Runtime asks for the OKs. While it is off, an action that needs one waits, and is never done without
   * it.
   */
  approvalEnabled: z.boolean().default(true),
  /** Another way to say answers: true is ANYONE, and false, as without any of the two, is NAMED. */
  answersStrangers: z.boolean().optional(),
  answers: AnswersSchema.optional(),
  /** Without them, it never steps aside. */
  teamHours: TeamHoursSchema.optional(),
  /** Without it, the agent only says that it did not find the answer. */
  notFoundPlace: NotFoundPlaceSchema.optional(),
  /** Until it is open, it answers only its team and whoever is part of open work, and takes part in no group. */
  open: z.boolean().optional(),
  answeredNumbers: AnsweredNumbersSchema.optional(),
  /**
   * Once the models cost this much, nothing new starts: a message is kept without an answer, and a request for new work
   * is refused with 409 `spending_limit_reached`. Work in progress is finished, so the cost may go beyond it.
   */
  spendingLimitUsd: SpendingLimitSchema.optional(),
  capabilities: TenantCapabilitiesSchema.optional(),
}).refine(saysWhomOnce, saidTwice);
/** The settings as the Runtime reads them, with the defaults filled in. */
export type TenantSettings = z.infer<typeof TenantSettingsSchema>;
/** The settings as an application writes them. */
export type TenantSettingsInput = z.input<typeof TenantSettingsSchema>;

/**
 * Only what changes in a tenant. A field that is sent replaces its whole earlier value, except capabilities, which
 * changes by name: each capability sent replaces its own entry, and the others stay as they were. Null removes a
 * field: the tenant is then as if it had never been said, so applicationAnswerMinutes goes back to 30. What the memory
 * already kept stays when memoryExcludedSubjects changes. The personality is one field here and is replaced whole, unlike
 * the one of an agent that was created through the API, which changes field by field.
 */
export const ChangeTenantSettingsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...z.strictObject(requiredTenantFields).partial().shape,
  status: TenantStatusSchema.optional(),
  personality: PersonalitySchema.nullable().optional(),
  retentionDays: RetentionDaysSchema.nullable().optional(),
  approvalRequirements: ApprovalRequirementsSchema.nullable().optional(),
  applicationAnswerMinutes: AnswerMinutesSchema.nullable().optional(),
  maximumActiveContacts: MaximumActiveContactsSchema.nullable().optional(),
  team: TeamSchema.nullable().optional(),
  groupsEnabled: z.boolean().nullable().optional(),
  groupSpeaksBySelf: GroupSpeaksBySelfListSchema.nullable().optional(),
  groupWorkDecidedBy: GroupWorkDecidedBySchema.nullable().optional(),
  memoryExcludedSubjects: MemoryExcludedSubjectsSchema.nullable().optional(),
  workEnabled: z.boolean().nullable().optional(),
  memoryEnabled: z.boolean().nullable().optional(),
  tenantDataPeople: TenantDataPeopleSchema.nullable().optional(),
  approvalEnabled: z.boolean().nullable().optional(),
  answersStrangers: z.boolean().nullable().optional(),
  answers: AnswersSchema.nullable().optional(),
  teamHours: TeamHoursSchema.nullable().optional(),
  notFoundPlace: NotFoundPlaceSchema.nullable().optional(),
  open: z.boolean().nullable().optional(),
  answeredNumbers: AnsweredNumbersSchema.nullable().optional(),
  spendingLimitUsd: SpendingLimitSchema.nullable().optional(),
  /** Turning one off is explicit, with enabled false. */
  capabilities: TenantCapabilitiesSchema.optional(),
}).refine((change) => Object.keys(change).length > 1, "A change says what changes.").refine(
  saysWhomOnce,
  saidTwice,
);
export type ChangeTenantSettings = z.infer<typeof ChangeTenantSettingsSchema>;

/**
 * What belongs to one tenant, and never comes from a general setup. It is all that is said of the tenant of an agent
 * that was created through the API, whose other fields come from the agent.
 */
export const TenantOwnSettingsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema,
  team: TeamSchema.optional(),
  tenantDataPeople: TenantDataPeopleSchema.optional(),
  answeredNumbers: AnsweredNumbersSchema.optional(),
  /** Only the application that created the agent says it: another app of the agent gets 403 `only_creator`. */
  spendingLimitUsd: SpendingLimitSchema.optional(),
});
export type TenantOwnSettings = z.infer<typeof TenantOwnSettingsSchema>;

/** Only what changes of it, as in ChangeTenantSettings. */
export const ChangeTenantOwnSettingsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema.optional(),
  status: TenantStatusSchema.optional(),
  team: TeamSchema.nullable().optional(),
  tenantDataPeople: TenantDataPeopleSchema.nullable().optional(),
  answeredNumbers: AnsweredNumbersSchema.nullable().optional(),
  /** As in TenantOwnSettings. */
  spendingLimitUsd: SpendingLimitSchema.nullable().optional(),
}).refine((change) => Object.keys(change).length > 1, "A change says what changes.");
export type ChangeTenantOwnSettings = z.infer<typeof ChangeTenantOwnSettingsSchema>;
