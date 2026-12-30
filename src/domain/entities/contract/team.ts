import { z } from "zod";
import { ExternalIdSchema, NameSchema, ShortTextSchema, UtcInstantSchema } from "./values.ts";

/** A phone in international format: a plus sign, the country code and only digits. In Brazil, with or without the 9. */
export const TeamPhoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/u);

/** Whether the person can be asked now. Nothing but the introduction reaches someone before they confirm. */
export const TeamMemberStateSchema = z.enum([
  /** The agent introduces itself within the hours it may write first, and waits for the person's yes. */
  "INVITED",
  "CONFIRMED",
  /** Whoever answered the introduction said it is not their number. */
  "WRONG_NUMBER",
  /** The person said they do not want to help. */
  "REFUSED",
]);
export type TeamMemberState = z.infer<typeof TeamMemberStateSchema>;

/** Someone on the list of people the agent asks for help, in the order it asks them. */
export const TeamMemberSchema = z.strictObject({
  memberId: z.uuid(),
  name: NameSchema,
  phone: TeamPhoneSchema,
  /** What they take care of, such as "preços e pagamentos". Null when nothing in particular. */
  subject: ShortTextSchema.nullable(),
  /** May answer questions that the agent does not know. */
  mayAnswer: z.boolean(),
  /** May give the OK that the agent waits for before it does something. */
  mayApprove: z.boolean(),
  /** May take over a conversation. */
  mayTake: z.boolean(),
  state: TeamMemberStateSchema,
  stateSince: UtcInstantSchema,
  /** From 1, in the order the agent asks. */
  position: z.int().positive(),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

export const TeamSchema = z.strictObject({ members: z.array(TeamMemberSchema) });
export type Team = z.infer<typeof TeamSchema>;

const teamMemberFields = {
  name: NameSchema,
  phone: z.string().max(40),
  subject: ShortTextSchema.nullable(),
  mayAnswer: z.boolean(),
  mayApprove: z.boolean(),
  mayTake: z.boolean(),
};

const memberReferenceFields = { externalTenantId: ExternalIdSchema, memberId: z.uuid() };

/**
 * Puts someone at the end of the list. They start `INVITED`, and the agent introduces itself within the hours it may
 * write first. An owner of the agent who is added is confirmed already, and gets no introduction.
 *
 * Refused with `invalid_phone` when the phone is not in international format, `phone_taken` when someone on the list
 * has the same phone, also written with or without the ninth digit in Brazil, and `own_number` when it is the agent's
 * own number.
 */
export const AddTeamMemberSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...teamMemberFields,
  subject: teamMemberFields.subject.optional(),
});
export type AddTeamMember = z.infer<typeof AddTeamMemberSchema>;

/** Changes any of the fields. A new phone makes the person `INVITED` again, and the agent introduces itself again. */
export const ChangeTeamMemberSchema = z.strictObject({
  ...memberReferenceFields,
  ...z.strictObject(teamMemberFields).partial().shape,
});
export type ChangeTeamMember = z.infer<typeof ChangeTeamMemberSchema>;

/** Takes someone off the list. An owner of the agent stays an owner. */
export const RemoveTeamMemberSchema = z.strictObject(memberReferenceFields);
export type RemoveTeamMember = z.infer<typeof RemoveTeamMemberSchema>;

/** The new order of the list: every member, each once. Refused with `order_mismatch` otherwise. */
export const OrderTeamSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  memberIds: z.array(z.uuid()).max(200),
});
export type OrderTeam = z.infer<typeof OrderTeamSchema>;

/** How the agent chooses whom to ask, and what it does when nobody answers. */
const teamSettingsFields = {
  /** Who knows the subject first and then the list's order, or only the list's order. */
  routing: z.enum(["SUBJECT_THEN_ORDER", "ORDER"]),
  /** How long it waits for each person, counted only within the hours it may write first. */
  waitMinutes: z.int().min(5).max(1440),
  /** When that time is over: ask the next person, or go on waiting for the same one. */
  whenNoAnswer: z.enum(["NEXT", "SAME"]),
  /** Whether the agent's owners get an email when a question waits for nobody. */
  emailOwners: z.boolean(),
};

export const TeamSettingsSchema = z.strictObject({
  ...teamSettingsFields,
  /**
   * The owner that the agent would ask now because nobody on the list can answer: nobody on it, nobody confirmed,
   * nobody who may answer. The owner who confirmed first, unless they are on the list and may not answer. Null when
   * someone on the list can answer, or no owner is confirmed.
   */
  ownerFallback: z.strictObject({ externalPersonId: ExternalIdSchema.nullable(), phone: TeamPhoneSchema })
    .nullable(),
});
export type TeamSettings = z.infer<typeof TeamSettingsSchema>;

export const ChangeTeamSettingsSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ...z.strictObject(teamSettingsFields).partial().shape,
});
export type ChangeTeamSettings = z.infer<typeof ChangeTeamSettingsSchema>;
