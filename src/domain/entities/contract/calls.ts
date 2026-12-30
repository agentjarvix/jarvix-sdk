import { z } from "zod";
import { GroupIdSchema, GroupParticipationSchema } from "./group.ts";
import { AddressSchema, hasDistinctPeople, PersonReferenceSchema } from "./person.ts";
import {
  CursorSchema,
  ExternalIdSchema,
  NameSchema,
  ShortTextSchema,
  TextSchema,
  TimeZoneSchema,
} from "./values.ts";

/** The answer to a QUESTION_ASKED. When the application does not know, the Runtime asks the tenant's team. */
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

/**
 * The answer to an APPROVAL_REQUESTED that waits for nobody, or another person to ask instead of the one it waits for,
 * who then no longer decides and is told that it is no longer needed. Refused when the OK is not pending.
 */
export const NameApproverSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  workId: z.uuidv7(),
  approvalId: z.uuidv7(),
  approver: PersonReferenceSchema,
});
export type NameApprover = z.infer<typeof NameApproverSchema>;

export const GetWorkSchema = z.strictObject({ externalTenantId: ExternalIdSchema, workId: z.uuidv7() });
export type GetWork = z.infer<typeof GetWorkSchema>;

/** The groups that the tenant's number is in, for the application to choose from, or those that one person is in. */
export const ListGroupsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  person: PersonReferenceSchema.optional(),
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
 * Whether the application has this person registered, for an agent that answers REGISTERED. Only the application says
 * so, in its calls about people: having an id is not enough, and no tool of the model changes it.
 */
export const RegisteredSchema = z.boolean();

/**
 * Says who someone is, which only the application can do: that these addresses are the same person, or which of its
 * own ids belongs to someone the Runtime already knows. An address of someone else moves to this person, and nothing
 * else of the two becomes one. Refused while that someone else has open work.
 *
 * With no address, the application's own id is enough, such as for someone who only talks on its pages. The same id
 * with an address, later, gives the address to the same person.
 *
 * With `trial`, the person is made up, to try an agent: only the application that created the agent registers one, and
 * repeating the call gives the same person. They are a customer on its pages, heard even before the agent is open,
 * never have an address, are never of the team, and are erased 24 hours after they last wrote. Refused for the id of
 * someone real, as any other call here is for theirs.
 */
export const IdentifyPersonSchema = z.union([
  z.strictObject({
    externalTenantId: ExternalIdSchema,
    person: PersonReferenceSchema,
    addresses: z.array(AddressSchema).max(10).optional(),
    /** Sent once to each of these addresses, as it is, after they are the person's. */
    confirmationText: TextSchema.optional(),
    registered: RegisteredSchema.optional(),
  })
    .refine(({ person, addresses = [] }) => addresses.length > 0 || "externalPersonId" in person, {
      error: "Without an address, the person needs the application's own id.",
      path: ["addresses"],
    })
    .refine(
      ({ addresses = [], confirmationText }) => addresses.length > 0 || confirmationText === undefined,
      {
        error: "There is no address to send it to.",
        path: ["confirmationText"],
      },
    ),
  z.strictObject({
    externalTenantId: ExternalIdSchema,
    personId: z.uuidv7(),
    externalPersonId: ExternalIdSchema,
  }),
  z.strictObject({
    externalTenantId: ExternalIdSchema,
    externalPersonId: ExternalIdSchema,
    trial: z.literal(true),
  }),
]);
export type IdentifyPerson = z.infer<typeof IdentifyPersonSchema>;

/**
 * Asks for the proof that an address is of this person: they get a code in their private conversation, and send it
 * back from the address. An ADDRESS_PROVEN tells when it arrives, and only IdentifyPerson gives them the address. The
 * code holds until it is used, or until another call for the same person replaces it. Refused when the address is
 * already theirs, is the tenant's or is not on the channel.
 */
export const ProveAddressSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  person: PersonReferenceSchema,
  address: AddressSchema,
  /**
   * What the person reads, in the application's words. The Runtime fills in {code}, which is required, {number}, the
   * address to prove, and {tenantNumber}, where the code is sent back to.
   */
  text: TextSchema.refine((text) => text.includes("{code}"), "The text says {code}."),
});
export type ProveAddress = z.infer<typeof ProveAddressSchema>;

const groupReferenceFields = { externalTenantId: ExternalIdSchema, groupId: GroupIdSchema };

export const GetGroupSchema = z.strictObject(groupReferenceFields);
export type GetGroup = z.infer<typeof GetGroupSchema>;

/** A group of people that the application makes, with no group behind it in any channel. */
export const CreateGroupSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema,
  /** People the Runtime already knows. */
  members: z.array(PersonReferenceSchema).min(1).max(50).refine(
    hasDistinctPeople,
    "A person is listed once.",
  ),
});
export type CreateGroup = z.infer<typeof CreateGroupSchema>;

export const RenameGroupSchema = z.strictObject({ ...groupReferenceFields, name: NameSchema });
export type RenameGroup = z.infer<typeof RenameGroupSchema>;

/**
 * Changes how the Runtime takes part in a group of WhatsApp that the tenant's number is in. Who may do it is the
 * application's rule. A group of a person's own number is refused: only that person changes it, in their chat.
 */
export const ChangeGroupParticipationSchema = z.strictObject({
  ...groupReferenceFields,
  participation: GroupParticipationSchema,
});
export type ChangeGroupParticipation = z.infer<typeof ChangeGroupParticipationSchema>;

/** Adding someone who is already in the group changes nothing. */
export const AddGroupMemberSchema = z.strictObject({
  ...groupReferenceFields,
  person: PersonReferenceSchema,
});
export type AddGroupMember = z.infer<typeof AddGroupMemberSchema>;

/** Removing someone who is not in the group changes nothing. Who may do it is the application's rule. */
export const RemoveGroupMemberSchema = z.strictObject({
  ...groupReferenceFields,
  person: PersonReferenceSchema,
});
export type RemoveGroupMember = z.infer<typeof RemoveGroupMemberSchema>;

/**
 * Erases the group with its conversation, files, memory and work, except the work that the application asked for,
 * which goes on without the group.
 */
export const DeleteGroupSchema = z.strictObject(groupReferenceFields);
export type DeleteGroup = z.infer<typeof DeleteGroupSchema>;

/**
 * Hands back to the Runtime the conversation with a person, or of a group of WhatsApp, that the tenant's team has:
 * they wrote in it by hand, from the tenant's number, or the Runtime passed it to them. The Runtime answers there again
 * from the next message on. Returning one that the team does not have changes nothing.
 */
export const ReturnConversationSchema = z.union([
  z.strictObject({ externalTenantId: ExternalIdSchema, person: PersonReferenceSchema }),
  z.strictObject(groupReferenceFields),
]);
export type ReturnConversation = z.infer<typeof ReturnConversationSchema>;

/** Who has this address, among the people the Runtime already knows. */
export const FindPersonSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  address: AddressSchema,
});
export type FindPerson = z.infer<typeof FindPersonSchema>;

/** What someone said about themselves, such as the name they go by or their own time zone, and whether they are registered. */
export const ChangePersonProfileSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  person: PersonReferenceSchema,
  name: NameSchema.optional(),
  timeZone: TimeZoneSchema.optional(),
  registered: RegisteredSchema.optional(),
}).refine((change) => Object.keys(change).length > 2, "A change says what changes.");
export type ChangePersonProfile = z.infer<typeof ChangePersonProfileSchema>;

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
