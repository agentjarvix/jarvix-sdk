import { z } from "zod";
import { OutcomeSchema, ReceivedOutcomeSchema } from "./outcome.ts";
import { KnownPersonSchema, ReceivedKnownPersonSchema } from "./person.ts";
import { CursorSchema, UnknownValueSchema, UtcInstantSchema } from "./values.ts";

export const ParticipantStatusSchema = z.enum(["WAITING", "CONTACTED", "REPLIED", "RELEASED", "UNREACHABLE"]);
/** What a reply said of the contact: a closed business, a wrong number or a refusal of this work. */
export const ParticipantOutcomeSchema = z.enum(["CLOSED", "WRONG_NUMBER", "REFUSED"]);
/** What a person answered to a notice that asks for a confirmation. */
export const ParticipantAnswerSchema = z.enum(["CONFIRMED", "CANNOT"]);
export type ParticipantAnswer = z.infer<typeof ParticipantAnswerSchema>;

const participantFields = {
  contactedAt: UtcInstantSchema.nullable(),
  /** The first reply that a person wrote. */
  firstReplyAt: UtcInstantSchema.nullable(),
  /** Whether this is who the work chose. Absent when the Runtime did not say. */
  chosen: z.boolean().optional(),
  /**
   * When the Runtime writes to them, while the number's limit for the day holds the message back. Absent when the
   * Runtime did not say.
   */
  nextAttemptAt: UtcInstantSchema.nullable().optional(),
};

/** A person with whom a piece of work talks. */
export const ParticipantSchema = z.strictObject({
  ...participantFields,
  person: KnownPersonSchema,
  status: ParticipantStatusSchema,
  outcome: ParticipantOutcomeSchema.nullable(),
  /**
   * Null while they did not confirm nor say that they cannot, such as after a question. Absent when the Runtime did not
   * say.
   */
  answer: ParticipantAnswerSchema.nullable().optional(),
});
export type Participant = z.infer<typeof ParticipantSchema>;

export const ReceivedParticipantSchema = z.object({
  ...participantFields,
  person: ReceivedKnownPersonSchema,
  status: ParticipantStatusSchema.or(UnknownValueSchema),
  outcome: ParticipantOutcomeSchema.or(UnknownValueSchema).nullable(),
  answer: ParticipantAnswerSchema.or(UnknownValueSchema).nullable().optional(),
});
export type ReceivedParticipant = z.infer<typeof ReceivedParticipantSchema>;

/** WITHDRAWN: whoever gave the OK took it back before the action was done. */
export const ApprovalStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED", "EXPIRED", "WITHDRAWN"]);

const approvalFields = {
  /** What NameApprover answers to. Absent when the Runtime did not say. */
  approvalId: z.uuidv7().optional(),
  /** The name of the action, and what exactly was approved. */
  action: z.string().min(1),
  description: z.string().min(1),
  requestedAt: UtcInstantSchema,
  /** When it was last decided: for a withdrawn OK, when it was taken back. */
  decidedAt: UtcInstantSchema.nullable(),
};

/** An OK for one exact action. When a condition changes, it takes another one. */
export const ApprovalSchema = z.strictObject({
  ...approvalFields,
  status: ApprovalStatusSchema,
  /**
   * The one person asked, even after the decision. Null while nobody is named: the Runtime waits for the application to
   * say who decides. In work opened in a group with nobody named, it is the member who asked, and any member may decide
   * when the tenant's groupWorkDecidedBy is ANY_MEMBER. Absent when the Runtime did not say.
   */
  waitingFor: KnownPersonSchema.nullable().optional(),
  /** Null while pending, or when that person was erased. */
  decidedBy: KnownPersonSchema.nullable(),
});
export type Approval = z.infer<typeof ApprovalSchema>;

export const ReceivedApprovalSchema = z.object({
  ...approvalFields,
  status: ApprovalStatusSchema.or(UnknownValueSchema),
  waitingFor: ReceivedKnownPersonSchema.nullable().optional(),
  decidedBy: ReceivedKnownPersonSchema.nullable(),
});
export type ReceivedApproval = z.infer<typeof ReceivedApprovalSchema>;

/** A fact is not a kind of work: the work it starts is an objective or a conversation. */
export const WorkKindSchema = z.enum(["OBJECTIVE", "CONVERSATION"]);
export const WorkStatusSchema = z.enum(["OPEN", "CLOSED"]);
/** TEAM: a question of a conversation waits for the people of the tenant who help. */
export const WaitingForSchema = z.enum(["REQUESTER", "EXTERNAL", "INTERVENTION", "TEAM"]);

const workFields = {
  workId: z.uuidv7(),
  /** Null when the work started in a chat. */
  externalRequestId: z.string().nullable(),
  goal: z.string().min(1),
  /** The work that continues this one, when both were about the same problem. */
  mergedIntoWorkId: z.uuidv7().nullable(),
};

const workRequesterFields = {
  /** The Runtime's own id. */
  personId: z.uuidv7(),
  /** Null when the application gave none. */
  externalPersonId: z.string().nullable(),
  name: z.string().nullable(),
};

/** Whom a work is done for. */
export const WorkRequesterSchema = z.strictObject(workRequesterFields);
export type WorkRequester = z.infer<typeof WorkRequesterSchema>;

export const ReceivedWorkRequesterSchema = z.object(workRequesterFields);

/** What the Runtime does to answer a request or someone who wrote, from the start to the result. */
export const WorkSchema = z.strictObject({
  ...workFields,
  kind: WorkKindSchema,
  status: WorkStatusSchema,
  /** What open work waits for; null when it waits for nothing. */
  waitingFor: WaitingForSchema.nullable(),
  participants: z.array(ParticipantSchema),
  approvals: z.array(ApprovalSchema),
  outcome: OutcomeSchema.nullable(),
  /** Whom it is done for; null when it is for nobody, and absent when the Runtime did not say. */
  requester: WorkRequesterSchema.nullable().optional(),
}).refine(
  (work) => (work.status === "CLOSED") === (work.outcome !== null || work.mergedIntoWorkId !== null),
  {
    path: ["outcome"],
    error: "Only closed work has an outcome or continues in another one, and it has one of them.",
  },
).refine((work) => work.status === "OPEN" || work.waitingFor === null, {
  path: ["waitingFor"],
  error: "Closed work waits for nothing.",
});
export type Work = z.infer<typeof WorkSchema>;

export const ReceivedWorkSchema = z.object({
  ...workFields,
  kind: WorkKindSchema.or(UnknownValueSchema),
  status: WorkStatusSchema.or(UnknownValueSchema),
  waitingFor: WaitingForSchema.or(UnknownValueSchema).nullable(),
  participants: z.array(ReceivedParticipantSchema),
  approvals: z.array(ReceivedApprovalSchema),
  outcome: ReceivedOutcomeSchema.nullable(),
  requester: ReceivedWorkRequesterSchema.nullable().optional(),
});
export type ReceivedWork = z.infer<typeof ReceivedWorkSchema>;

/** The answer to ListWork. A null cursor ends the list. */
export const WorkPageSchema = z.strictObject({
  work: z.array(WorkSchema),
  next: CursorSchema.nullable(),
  /** All the work that the call asks for, and not only this page; absent when the Runtime did not say. */
  total: z.int().nonnegative().optional(),
});
export type WorkPage = z.infer<typeof WorkPageSchema>;

export const ReceivedWorkPageSchema = z.object({
  work: z.array(ReceivedWorkSchema),
  next: CursorSchema.nullable(),
  total: z.int().nonnegative().optional(),
});
export type ReceivedWorkPage = z.infer<typeof ReceivedWorkPageSchema>;
