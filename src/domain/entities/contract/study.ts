import { z } from "zod";
import { ContactHoursSchema } from "./agent-settings.ts";
import {
  ExternalIdSchema,
  LongTextSchema,
  NameSchema,
  UnknownValueSchema,
  UtcInstantSchema,
} from "./values.ts";

/** How far a study is. */
export const StudyStateSchema = z.enum([
  /** It waits for its sources to be read for the first time, or chooses what to read of them. */
  "WAITING",
  "READING",
  /** Everything was read. */
  "DONE",
  /**
   * It ended at its limit of time or cost or with every agent that uses its sources turned off, or could not
   * read something. See `unread`.
   */
  "PARTIAL",
  /** It ended with nothing read. */
  "FAILED",
]);
export type StudyState = z.infer<typeof StudyStateSchema>;

/**
 * Starts a study of all that the tenant gave, or of one file that was sent. A file that is sent once the tenant had a
 * study of everything is studied by itself without this: it is for trying again.
 */
export const StartStudySchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  sourceId: z.uuid().optional(),
});
export type StartStudy = z.infer<typeof StartStudySchema>;

/** What a statement is about. A limit of value, such as the biggest discount, is never one: it is asked. */
export const StudyStatementKindSchema = z.enum([
  "FACT",
  "PRICE",
  "RULE",
  "HOURS",
  "TONE",
  "DOES",
  "DOES_NOT",
]);
export type StudyStatementKind = z.infer<typeof StudyStatementKindSchema>;

/** What the owner said of a statement: that it holds, or that it does not. */
export const StatementDecisionSchema = z.enum(["YES", "NO"]);
export type StatementDecision = z.infer<typeof StatementDecisionSchema>;

/**
 * Answers a statement of a study, or changes the answer. A RULE that gets YES is in force at once, and one that gets NO
 * is not. A later study keeps the answer while the words of the source are the same. A RULE or a PRICE also has to say
 * the same itself, so that nothing holds that the owner did not read.
 */
export const DecideStatementSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  statementId: z.uuidv7(),
  /** Null takes the answer back: the statement is as if nobody had answered it. */
  decision: StatementDecisionSchema.nullable(),
  /** What holds instead of the statement, in the owner's words. Only with YES. */
  correction: LongTextSchema.optional(),
}).refine(({ correction, decision }) => correction === undefined || decision === "YES", {
  path: ["correction"],
  error: "A correction is what the owner says that holds.",
});
export type DecideStatement = z.infer<typeof DecideStatementSchema>;

const statementFields = {
  id: z.uuidv7(),
  text: z.string(),
  /** The amount as the source writes it, for a price; null for anything else. */
  value: z.string().nullable(),
  /** The words of the source that support it. */
  quote: z.string(),
  /** Where the words are. */
  address: z.string(),
  /** Whether only the owner can say that it holds. */
  toConfirm: z.boolean(),
};

/** What kind of source the words are from. A NOTE is what the owner said, and its address leads nowhere. */
export const StudySourceKindSchema = z.enum(["SITE", "FILE", "NOTE"]);
export type StudySourceKind = z.infer<typeof StudySourceKindSchema>;

const correctionFields = {
  text: z.string(),
  /** Whether the source changed after it and still says something else, so that the owner is asked again. */
  sourceDisagrees: z.boolean(),
};

/** What the owner wrote in the place of a statement. It holds until the owner changes it, whatever the source says. */
export const StatementCorrectionSchema = z.strictObject(correctionFields);
export type StatementCorrection = z.infer<typeof StatementCorrectionSchema>;

/** Something that the business's own sources say of it. It is a draft, for the owner to read. */
export const StudyStatementSchema = z.strictObject({
  ...statementFields,
  kind: StudyStatementKindSchema,
  /** Not there until the owner answers. */
  decision: StatementDecisionSchema.optional(),
  /** The source of the Knowledge Base that the words are from. */
  sourceId: z.uuid().optional(),
  sourceKind: StudySourceKindSchema.optional(),
  /** The title of the page or file, when it has one. */
  title: z.string().optional(),
  /** The page of the file, from 1. */
  page: z.int().positive().optional(),
  correction: StatementCorrectionSchema.optional(),
});
export type StudyStatement = z.infer<typeof StudyStatementSchema>;

const proposalFields = {
  /** Fits the field as it is. To accept it, whoever set the agent up sends it as any other change of its setup. */
  proposed: LongTextSchema,
  /** What the agent uses now; null when nobody said it. */
  current: z.string().nullable(),
  /** The statements that it was made of. */
  statementIds: z.array(z.uuidv7()).min(1),
  /** Those that did not fit in the field. */
  leftOutIds: z.array(z.uuidv7()),
};

/** A text for a field of the agent's personality, made of the statements word by word. */
export const StudyProposalSchema = z.strictObject(proposalFields);
export type StudyProposal = z.infer<typeof StudyProposalSchema>;

const statementIdsField = { statementIds: z.array(z.uuidv7()).min(1) };

/** The name that the agent gives itself, as the sources write the name of the business. */
export const StudyNameProposalSchema = z.strictObject({
  proposed: NameSchema,
  current: z.string().nullable(),
  ...statementIdsField,
});
export type StudyNameProposal = z.infer<typeof StudyNameProposalSchema>;

/** The opening hours of the sources, as the contact hours of the agent. */
export const StudyHoursProposalSchema = z.strictObject({
  proposed: z.array(ContactHoursSchema).min(1).max(50),
  current: z.array(ContactHoursSchema).nullable(),
  ...statementIdsField,
  /** Those that say other hours for the same time of the week. */
  leftOutIds: z.array(z.uuidv7()),
});
export type StudyHoursProposal = z.infer<typeof StudyHoursProposalSchema>;

/** A capability that fits the business. It stays off until it is turned on as any other. */
export const StudyCapabilityProposalSchema = z.strictObject({
  /** Of one that the platform has installed. */
  capabilityId: NameSchema,
  rule: LongTextSchema.optional(),
  /** They fit the capability's own settings. An amount of money is never one of them: it is asked. */
  settings: z.record(z.string(), z.json()).optional(),
  ...statementIdsField,
});
export type StudyCapabilityProposal = z.infer<typeof StudyCapabilityProposalSchema>;

/** What the owner is asked when no source says it. The biggest discount is always asked. */
export const StudyQuestionSchema = z.enum(["BIGGEST_DISCOUNT", "FULL_SCHEDULE", "WHO_HELPS", "NEVER_KEPT"]);
export type StudyQuestion = z.infer<typeof StudyQuestionSchema>;

/** Why an address was not read, whole or in part. */
export const UnreadReasonSchema = z.enum([
  /** The site did not answer, or refused. */
  "NOT_OPENED",
  /** It opened and had no text that can be read, as a photo that is too dark. */
  "NOT_LEGIBLE",
  "TOO_LARGE",
  /** The study ended at its limit before it. */
  "LIMIT",
  "OTHER",
]);
export type UnreadReason = z.infer<typeof UnreadReasonSchema>;

const studyFields = {
  studyId: z.uuidv7(),
  /** The addresses of what was not read, whole or in part. While it reads, only what it already knows. */
  unread: z.array(z.string()),
  createdAt: UtcInstantSchema,
};

/**
 * The last study of what a tenant gave to the Knowledge Base, with what it wrote so far. A tenant has one open study at
 * a time: starting another while it is open gives the same one.
 */
export const StudySchema = z.strictObject({
  ...studyFields,
  state: StudyStateSchema,
  /** FIRST reads who the business is and what it charges, REST everything else; null while it reads nothing. */
  pass: z.enum(["FIRST", "REST"]).nullable(),
  statements: z.array(StudyStatementSchema),
  /** Each is there only when some statement is about it. */
  proposals: z.strictObject({
    tone: StudyProposalSchema.optional(),
    does: StudyProposalSchema.optional(),
    doesNot: StudyProposalSchema.optional(),
    name: StudyNameProposalSchema.optional(),
    contactHours: StudyHoursProposalSchema.optional(),
    capabilities: z.array(StudyCapabilityProposalSchema).optional(),
  }),
  /** What is left to ask the owner. Not there while it reads. */
  questions: z.array(StudyQuestionSchema).optional(),
  /** For those of the unread whose reason is known. */
  unreadReasons: z.array(z.strictObject({ address: z.string(), reason: UnreadReasonSchema })).optional(),
});
export type Study = z.infer<typeof StudySchema>;

const ReceivedStudyProposalSchema = z.object(proposalFields);

const ReceivedStudyHoursSchema = z.object({
  weekdays: z.array(z.int()),
  start: z.string(),
  end: z.string(),
});

export const ReceivedStudySchema = z.object({
  ...studyFields,
  state: StudyStateSchema.or(UnknownValueSchema),
  pass: z.enum(["FIRST", "REST"]).or(UnknownValueSchema).nullable(),
  statements: z.array(
    z.object({
      ...statementFields,
      kind: StudyStatementKindSchema.or(UnknownValueSchema),
      decision: StatementDecisionSchema.or(UnknownValueSchema).optional(),
      sourceId: z.uuid().optional(),
      sourceKind: StudySourceKindSchema.or(UnknownValueSchema).optional(),
      title: z.string().optional(),
      page: z.int().optional(),
      correction: z.object(correctionFields).optional(),
    }),
  ),
  proposals: z.object({
    tone: ReceivedStudyProposalSchema.optional(),
    does: ReceivedStudyProposalSchema.optional(),
    doesNot: ReceivedStudyProposalSchema.optional(),
    name: z.object({ proposed: z.string(), current: z.string().nullable(), ...statementIdsField }).optional(),
    contactHours: z.object({
      proposed: z.array(ReceivedStudyHoursSchema),
      current: z.array(ReceivedStudyHoursSchema).nullable(),
      ...statementIdsField,
      leftOutIds: z.array(z.uuidv7()),
    }).optional(),
    capabilities: z.array(z.object({
      capabilityId: z.string(),
      rule: z.string().optional(),
      settings: z.record(z.string(), z.json()).optional(),
      ...statementIdsField,
    })).optional(),
  }),
  questions: z.array(StudyQuestionSchema.or(UnknownValueSchema)).optional(),
  unreadReasons: z.array(z.object({
    address: z.string(),
    reason: UnreadReasonSchema.or(UnknownValueSchema),
  })).optional(),
});
export type ReceivedStudy = z.infer<typeof ReceivedStudySchema>;
