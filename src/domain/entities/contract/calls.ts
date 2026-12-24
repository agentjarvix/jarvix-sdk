import { z } from "zod";
import { AddressesSchema, PersonReferenceSchema } from "./person.ts";
import { CursorSchema, ExternalIdSchema, NameSchema, ShortTextSchema, TextSchema } from "./values.ts";

/** The answer to a QUESTION_ASKED. When the application does not know, Envoy asks the tenant's team. */
export const AnswerQuestionSchema = z.union([
  z.strictObject({ externalTenantId: ExternalIdSchema, questionId: z.uuidv7(), answer: TextSchema }),
  z.strictObject({ externalTenantId: ExternalIdSchema, questionId: z.uuidv7(), unknown: z.literal(true) }),
]);
export type AnswerQuestion = z.infer<typeof AnswerQuestionSchema>;

/** The answer to a CONFIRMATION_REQUESTED. */
export const ConfirmObjectiveSchema = z.discriminatedUnion("confirmed", [
  z.strictObject({ externalTenantId: ExternalIdSchema, workId: z.uuidv7(), confirmed: z.literal(true) }),
  z.strictObject({
    externalTenantId: ExternalIdSchema,
    workId: z.uuidv7(),
    confirmed: z.literal(false),
    /** What is still missing. */
    reason: ShortTextSchema,
  }),
]);
export type ConfirmObjective = z.infer<typeof ConfirmObjectiveSchema>;

export const GetWorkSchema = z.strictObject({ externalTenantId: ExternalIdSchema, workId: z.uuidv7() });
export type GetWork = z.infer<typeof GetWorkSchema>;

/** The groups that the tenant's number is in, for the application to choose from. */
export const ListGroupsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  after: CursorSchema.optional(),
});
export type ListGroups = z.infer<typeof ListGroupsSchema>;

/** The work in progress of a tenant, or only what uses one capability. */
export const ListWorkSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  capability: NameSchema.optional(),
  after: CursorSchema.optional(),
});
export type ListWork = z.infer<typeof ListWorkSchema>;

/** What to do with the work in progress when a capability is turned off or, without one, when the tenant leaves. */
export const FinishOrCancelWorkSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  capability: NameSchema.optional(),
  decision: z.enum(["FINISH", "CANCEL"]),
});
export type FinishOrCancelWork = z.infer<typeof FinishOrCancelWorkSchema>;

/**
 * Says who someone is, which only the application can do: that these addresses are the same person, or which of its
 * own ids belongs to someone Envoy already knows.
 */
export const IdentifyPersonSchema = z.union([
  z.strictObject({
    externalTenantId: ExternalIdSchema,
    person: PersonReferenceSchema,
    addresses: AddressesSchema,
  }),
  z.strictObject({
    externalTenantId: ExternalIdSchema,
    personId: z.uuidv7(),
    externalPersonId: ExternalIdSchema,
  }),
]);
export type IdentifyPerson = z.infer<typeof IdentifyPersonSchema>;

/** Everything about the person leaves the tenant, and a PERSON_ERASED tells when it is done. */
export const ErasePersonSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  person: PersonReferenceSchema,
});
export type ErasePerson = z.infer<typeof ErasePersonSchema>;

/** The events not delivered, kept for 30 days, or less when the tenant keeps its conversations for less. */
export const ListOutboxEventsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  workId: z.uuidv7().optional(),
  after: CursorSchema.optional(),
});
export type ListOutboxEvents = z.infer<typeof ListOutboxEventsSchema>;
