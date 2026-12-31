import { z } from "zod";

/**
 * The headers of a notice, in the open Standard Webhooks format. The id is the event's, the same in every attempt.
 * The signature lists one for each secret, separated by spaces, while the receiver's secret is being changed.
 */
export const webhookHeaders = {
  id: "webhook-id",
  timestamp: "webhook-timestamp",
  signature: "webhook-signature",
} as const;

/** What every notice to an app carries. Whoever sends it extends this with its own events and payloads. */
export const EventEnvelopeSchema = z.strictObject({
  /** The same event may arrive twice, and its id tells it apart. */
  id: z.uuidv7(),
  event: z.string().min(1),
  externalTenantId: z.string().min(1),
  /** The agent that it is about; absent when it is about the tenant and none of its agents. */
  externalAgentId: z.string().min(1).optional(),
  /** Its place among the events of the same subject, which may skip numbers; null when it has no order. */
  sequence: z.int().positive().nullable(),
  /** In UTC. */
  createdAt: z.iso.datetime(),
  payload: z.record(z.string(), z.json()),
});
export type EventEnvelope = z.infer<typeof EventEnvelopeSchema>;
