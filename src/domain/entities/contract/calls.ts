import { z } from "zod";
import { agentReference } from "./agent-reference.ts";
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

/** The answer to a QUESTION_ASKED. When the app does not know, the Runtime asks the tenant's team. */
export const AnswerQuestionSchema = z.union([
  z.strictObject({ ...agentReference, questionId: z.uuidv7(), answer: TextSchema }),
  z.strictObject({ ...agentReference, questionId: z.uuidv7(), unknown: z.literal(true) }),
]);
export type AnswerQuestion = z.infer<typeof AnswerQuestionSchema>;

/** The answer to a CONFIRMATION_REQUESTED. */
export const ConfirmObjectiveSchema = z.discriminatedUnion("confirmed", [
  z.strictObject({ ...agentReference, workId: z.uuidv7(), confirmed: z.literal(true) }),
  z.strictObject({
    ...agentReference,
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
  ...agentReference,
  workId: z.uuidv7(),
  approvalId: z.uuidv7(),
  approver: PersonReferenceSchema,
});
export type NameApprover = z.infer<typeof NameApproverSchema>;

export const GetWorkSchema = z.strictObject({ ...agentReference, workId: z.uuidv7() });
export type GetWork = z.infer<typeof GetWorkSchema>;

/** The groups that the agent's number is in, for the app to choose from, or those that one person is in. */
export const ListGroupsSchema = z.strictObject({
  ...agentReference,
  person: PersonReferenceSchema.optional(),
  after: CursorSchema.optional(),
});
export type ListGroups = z.infer<typeof ListGroupsSchema>;

/** The work in progress of an agent, or only what uses one capability. */
export const ListWorkSchema = z.strictObject({
  ...agentReference,
  capability: NameSchema.optional(),
  after: CursorSchema.optional(),
});
export type ListWork = z.infer<typeof ListWorkSchema>;

/** What to do with the work in progress when a capability is turned off or, without one, when the agent is removed. */
export const FinishOrCancelWorkSchema = z.strictObject({
  ...agentReference,
  capability: NameSchema.optional(),
  decision: z.enum(["FINISH", "CANCEL"]),
});
export type FinishOrCancelWork = z.infer<typeof FinishOrCancelWorkSchema>;

/**
 * Whether the app has this person registered, for an agent that answers REGISTERED. Only the app says
 * so, in its calls about people: having an id is not enough, and no tool of the model changes it.
 */
export const RegisteredSchema = z.boolean();

/**
 * Says who someone is, which only the app can do: that these addresses are the same person, or which of its
 * own ids belongs to someone the Runtime already knows. An address of someone else moves to this person, and nothing
 * else of the two becomes one. Refused while that someone else has open work.
 *
 * With no address, the app's own id is enough, such as for someone who only talks on its pages. The same id
 * with an address, later, gives the address to the same person.
 *
 * With `trial`, the person is made up, to try an agent: only the platform registers one, and
 * repeating the call gives the same person. They are a customer on its pages, heard even before the agent is open,
 * never have an address, are never of the team, and are erased 24 hours after they last wrote. Refused for the id of
 * someone real, as any other call here is for theirs.
 */
export const IdentifyPersonSchema = z.union([
  z.strictObject({
    ...agentReference,
    person: PersonReferenceSchema,
    addresses: z.array(AddressSchema).max(10).optional(),
    /** Sent once to each of these addresses, as it is, after they are the person's. */
    confirmationText: TextSchema.optional(),
    registered: RegisteredSchema.optional(),
  })
    .refine(({ person, addresses = [] }) => addresses.length > 0 || "externalPersonId" in person, {
      error: "Without an address, the person needs the app's own id.",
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
    ...agentReference,
    personId: z.uuidv7(),
    externalPersonId: ExternalIdSchema,
  }),
  z.strictObject({
    ...agentReference,
    externalPersonId: ExternalIdSchema,
    trial: z.literal(true),
  }),
]);
export type IdentifyPerson = z.infer<typeof IdentifyPersonSchema>;

/**
 * Asks for the proof that an address is of this person: they get a code in their private conversation, and send it
 * back from the address. An ADDRESS_PROVEN tells when it arrives, and only IdentifyPerson gives them the address. The
 * code holds until it is used, or until another call for the same person replaces it. Refused when the address is
 * already theirs, is the agent's or is not on the channel.
 */
export const ProveAddressSchema = z.strictObject({
  ...agentReference,
  person: PersonReferenceSchema,
  address: AddressSchema,
  /**
   * What the person reads, in the app's words. The Runtime fills in {code}, which is required, {number}, the
   * address to prove, and {agentNumber}, where the code is sent back to.
   */
  text: TextSchema.refine((text) => text.includes("{code}"), "The text says {code}."),
});
export type ProveAddress = z.infer<typeof ProveAddressSchema>;

const groupReferenceFields = { ...agentReference, groupId: GroupIdSchema };

export const GetGroupSchema = z.strictObject(groupReferenceFields);
export type GetGroup = z.infer<typeof GetGroupSchema>;

/** A group of people that the app makes, with no group behind it in any channel. */
export const CreateGroupSchema = z.strictObject({
  ...agentReference,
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
 * Changes how the Runtime takes part in a group of WhatsApp that the agent's number is in. Who may do it is the
 * app's rule. A group of a person's own number is refused: only that person changes it, in their chat.
 */
export const ChangeGroupParticipationSchema = z.strictObject({
  ...groupReferenceFields,
  participation: GroupParticipationSchema,
});
export type ChangeGroupParticipation = z.infer<typeof ChangeGroupParticipationSchema>;

/**
 * Asks to be told once, with GROUP_QUIET, when nobody has written in a group of WhatsApp for this long. Asking again
 * before that changes nothing. It is refused where the Runtime may not write by itself.
 */
export const RequestGroupQuietNoticeSchema = z.strictObject({
  ...groupReferenceFields,
  afterSeconds: z.int32().positive(),
});
export type RequestGroupQuietNotice = z.infer<typeof RequestGroupQuietNoticeSchema>;

/** Adding someone who is already in the group changes nothing. */
export const AddGroupMemberSchema = z.strictObject({
  ...groupReferenceFields,
  person: PersonReferenceSchema,
});
export type AddGroupMember = z.infer<typeof AddGroupMemberSchema>;

/** Removing someone who is not in the group changes nothing. Who may do it is the app's rule. */
export const RemoveGroupMemberSchema = z.strictObject({
  ...groupReferenceFields,
  person: PersonReferenceSchema,
});
export type RemoveGroupMember = z.infer<typeof RemoveGroupMemberSchema>;

/**
 * Erases the group with its conversation, files, memory and work, except the work that the app asked for,
 * which goes on without the group.
 */
export const DeleteGroupSchema = z.strictObject(groupReferenceFields);
export type DeleteGroup = z.infer<typeof DeleteGroupSchema>;

/**
 * Hands back to the Runtime the conversation with a person, or of a group of WhatsApp, that the tenant's team has:
 * they wrote in it by hand, from the agent's number, or the Runtime passed it to them. The Runtime answers there again
 * from the next message on. Returning one that the team does not have changes nothing.
 */
export const ReturnConversationSchema = z.union([
  z.strictObject({ ...agentReference, person: PersonReferenceSchema }),
  z.strictObject(groupReferenceFields),
]);
export type ReturnConversation = z.infer<typeof ReturnConversationSchema>;

/** Who has this address, among the people the Runtime already knows. */
export const FindPersonSchema = z.strictObject({
  ...agentReference,
  address: AddressSchema,
});
export type FindPerson = z.infer<typeof FindPersonSchema>;

/** What someone said about themselves, such as the name they go by or their own time zone, and whether they are registered. */
export const ChangePersonProfileSchema = z.strictObject({
  ...agentReference,
  person: PersonReferenceSchema,
  name: NameSchema.optional(),
  timeZone: TimeZoneSchema.optional(),
  registered: RegisteredSchema.optional(),
}).refine((change) => Object.keys(change).length > 3, "A change says what changes.");
export type ChangePersonProfile = z.infer<typeof ChangePersonProfileSchema>;

/** Everything about the person leaves the agent, and a PERSON_ERASED tells when it is done. */
export const ErasePersonSchema = z.strictObject({
  ...agentReference,
  person: PersonReferenceSchema,
});
export type ErasePerson = z.infer<typeof ErasePersonSchema>;

/** As ErasePerson, in every agent of the tenant that knows the person by this id. Each agent tells when it is done. */
export const EraseTenantPersonSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  externalPersonId: ExternalIdSchema,
});
export type EraseTenantPerson = z.infer<typeof EraseTenantPersonSchema>;

/** The events not delivered, kept for 30 days, or less when the agent keeps its conversations for less. */
export const ListOutboxEventsSchema = z.strictObject({
  ...agentReference,
  workId: z.uuidv7().optional(),
  after: CursorSchema.optional(),
});
export type ListOutboxEvents = z.infer<typeof ListOutboxEventsSchema>;
