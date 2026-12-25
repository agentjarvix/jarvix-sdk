import { z } from "zod";
import { MessageSchema, ReceivedMessageSchema } from "./message.ts";
import { UnknownValueSchema, UtcInstantSchema } from "./values.ts";

/** FAILED is work that was not achieved. */
export const OutcomeResultSchema = z.enum(["RESOLVED", "FAILED", "CANCELLED"]);

export const FailureReasonSchema = z.enum([
  "NO_PARTICIPANT",
  "PARTICIPANTS_UNRESPONSIVE",
  "REQUESTER_UNRESPONSIVE",
  "PROCESS_NOT_COMPLETABLE",
  "POLICY_CONSTRAINT",
  "SERVICE_UNAVAILABLE",
  "NO_RELIABLE_PATH",
]);

export const EvidenceTypeSchema = z.enum([
  "REQUESTER_CONFIRMATION",
  "PARTICIPANT_CONFIRMATION",
  "OBSERVED_RESULT",
]);

/** What proves the result. The message is null when there is none or when it was erased. */
export const EvidenceSchema = z.strictObject({
  type: EvidenceTypeSchema,
  message: MessageSchema.nullable(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

export const ReceivedEvidenceSchema = z.object({
  type: EvidenceTypeSchema.or(UnknownValueSchema),
  message: ReceivedMessageSchema.nullable(),
});
export type ReceivedEvidence = z.infer<typeof ReceivedEvidenceSchema>;

const commonFields = {
  /** What happened and, when it was not achieved, what was tried. */
  summary: z.string().min(1),
  /** What the request asked back, in the shape of its resultSchema. */
  data: z.record(z.string(), z.json()).nullable(),
};
const sentFields = {
  ...commonFields,
  result: OutcomeResultSchema,
  failureReason: FailureReasonSchema.nullable(),
  evidence: EvidenceSchema.nullable(),
};
const receivedFields = {
  ...commonFields,
  result: OutcomeResultSchema.or(UnknownValueSchema),
  failureReason: FailureReasonSchema.or(UnknownValueSchema).nullable(),
  evidence: ReceivedEvidenceSchema.nullable(),
};

interface JustifiedOutcome
{
  readonly result: z.infer<typeof OutcomeResultSchema>;
  readonly failureReason: z.infer<typeof FailureReasonSchema> | null;
  readonly evidence: Evidence | null;
}

/** Something done has evidence, and only a failure has a reason. */
function isJustified(outcome: JustifiedOutcome): boolean
{
  return (outcome.result !== "RESOLVED" || outcome.evidence !== null)
    && (outcome.result === "FAILED") === (outcome.failureReason !== null);
}

const unjustified = "A resolution needs evidence, and only a failure has a reason.";

/** What the Runtime concluded and the application has not confirmed yet. */
export const ProposedOutcomeSchema = z.strictObject(sentFields).refine(isJustified, unjustified);
export type ProposedOutcome = z.infer<typeof ProposedOutcomeSchema>;

export const ReceivedProposedOutcomeSchema = z.object(receivedFields);
export type ReceivedProposedOutcome = z.infer<typeof ReceivedProposedOutcomeSchema>;

/** How a piece of work ended, with its evidence. */
export const OutcomeSchema = z.strictObject({ ...sentFields, closedAt: UtcInstantSchema })
  .refine(isJustified, unjustified);
export type Outcome = z.infer<typeof OutcomeSchema>;

export const ReceivedOutcomeSchema = z.object({ ...receivedFields, closedAt: UtcInstantSchema });
export type ReceivedOutcome = z.infer<typeof ReceivedOutcomeSchema>;
