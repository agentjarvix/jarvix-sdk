import { z } from "zod";
import { EventEnvelopeSchema } from "./event-envelope.ts";

const payloadFields = {
  /** How many had nobody of the team to be asked. */
  nobodyToAsk: z.int().nonnegative(),
  /** How many were asked and nobody answered. */
  nobodyAnswered: z.int().nonnegative(),
  /** Whether there is somebody now that the agent may ask. */
  canAskSomeone: z.boolean(),
};
const ownFields = {
  /** The agent that has them. */
  externalAgentId: z.string().min(1),
  event: z.literal("TEAM_UNANSWERED"),
  sequence: z.null(),
};

/**
 * An agent has questions that wait for its team. It goes only to the platform, and never to an app: it is not one of the
 * events of the contract. It says how many, and never what they are or who asked.
 */
export const TeamUnansweredNoticeSchema = EventEnvelopeSchema.extend({
  ...ownFields,
  payload: z.strictObject(payloadFields),
});
export type TeamUnansweredNotice = z.infer<typeof TeamUnansweredNoticeSchema>;

/** The same notice as the platform reads it, which takes what a newer Runtime adds. */
export const ReceivedTeamUnansweredNoticeSchema = z.object({
  ...EventEnvelopeSchema.shape,
  ...ownFields,
  payload: z.object(payloadFields),
});
export type ReceivedTeamUnansweredNotice = z.infer<typeof ReceivedTeamUnansweredNoticeSchema>;
