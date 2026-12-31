import { z } from "zod";
import { ExternalIdSchema, LongTextSchema, UnknownValueSchema, UtcInstantSchema } from "./values.ts";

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
  decision: StatementDecisionSchema,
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

/** Something that the business's own sources say of it. It is a draft, for the owner to read. */
export const StudyStatementSchema = z.strictObject({
  ...statementFields,
  kind: StudyStatementKindSchema,
  /** Not there until the owner answers. */
  decision: StatementDecisionSchema.optional(),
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
  }),
});
export type Study = z.infer<typeof StudySchema>;

const ReceivedStudyProposalSchema = z.object(proposalFields);

export const ReceivedStudySchema = z.object({
  ...studyFields,
  state: StudyStateSchema.or(UnknownValueSchema),
  pass: z.enum(["FIRST", "REST"]).or(UnknownValueSchema).nullable(),
  statements: z.array(
    z.object({
      ...statementFields,
      kind: StudyStatementKindSchema.or(UnknownValueSchema),
      decision: StatementDecisionSchema.or(UnknownValueSchema).optional(),
    }),
  ),
  proposals: z.object({
    tone: ReceivedStudyProposalSchema.optional(),
    does: ReceivedStudyProposalSchema.optional(),
    doesNot: ReceivedStudyProposalSchema.optional(),
  }),
});
export type ReceivedStudy = z.infer<typeof ReceivedStudySchema>;
