import { z } from "zod";
import { CursorSchema, LongTextSchema, UtcInstantSchema } from "./values.ts";

/** The Runtime's own id of a group, taken from one of its answers and sent back as it came. */
export const GroupIdSchema = z.string().min(1).max(200);

/**
 * A group that a request uses, with the text of what can be said there. Everything else in the request is private:
 * when the Runtime writes in the group, its agent receives this text and not the rest.
 */
export const RequestGroupSchema = z.strictObject({ groupId: GroupIdSchema, text: LongTextSchema });
export type RequestGroup = z.infer<typeof RequestGroupSchema>;

/**
 * How the Runtime takes part in a group of WhatsApp. In BLOCKED, it does not follow the group. In OBSERVE, it follows
 * and never writes there. In PARTICIPATE, it answers there.
 */
export const GroupParticipationSchema = z.enum(["BLOCKED", "OBSERVE", "PARTICIPATE"]);
export type GroupParticipation = z.infer<typeof GroupParticipationSchema>;

const groupFields = { groupId: GroupIdSchema, name: z.string() };

export const GroupSchema = z.strictObject(groupFields);
export type Group = z.infer<typeof GroupSchema>;

export const ReceivedGroupSchema = z.object(groupFields);
export type ReceivedGroup = z.infer<typeof ReceivedGroupSchema>;

/** The answer to ListGroups. A null cursor ends the list. */
export const GroupPageSchema = z.strictObject({
  groups: z.array(GroupSchema),
  next: CursorSchema.nullable(),
});
export type GroupPage = z.infer<typeof GroupPageSchema>;

export const ReceivedGroupPageSchema = z.object({
  groups: z.array(ReceivedGroupSchema),
  next: CursorSchema.nullable(),
});
export type ReceivedGroupPage = z.infer<typeof ReceivedGroupPageSchema>;

const groupMemberFields = {
  /** The Runtime's own id. */
  personId: z.uuidv7(),
  /** Null when the application gave none. */
  externalPersonId: z.string().nullable(),
  name: z.string().nullable(),
  joinedAt: UtcInstantSchema,
};

/** A group with its members, from the one who has been in it the longest to the newest. */
export const GroupDetailsSchema = z.strictObject({
  ...groupFields,
  members: z.array(z.strictObject(groupMemberFields)),
});
export type GroupDetails = z.infer<typeof GroupDetailsSchema>;

export const ReceivedGroupDetailsSchema = z.object({
  ...groupFields,
  members: z.array(z.object(groupMemberFields)),
});
export type ReceivedGroupDetails = z.infer<typeof ReceivedGroupDetailsSchema>;
