import { z } from "zod";
import {
  CursorSchema,
  ExternalIdSchema,
  NameSchema,
  UnknownValueSchema,
  UtcInstantSchema,
} from "./values.ts";

/** How the WhatsApp number of an agent is now. */
export const NumberStateSchema = z.enum([
  /** The agent has no number. */
  "NONE",
  /** The connection is starting. */
  "CONNECTING",
  /** The QR code or the code to type waits for the phone. */
  "WAITING_FOR_PHONE",
  "CONNECTED",
  /** The connection was lost, and the Runtime goes on trying. What arrives meanwhile is answered once it is back. */
  "NO_CONNECTION",
  /** The Runtime tried for hours and stopped. Connecting again normally needs no new code. */
  "GAVE_UP",
  /** Disconnected through the API. Connecting again normally needs no new code. */
  "DISCONNECTED",
  /** Unlinked on the phone. Connecting again needs a new code. */
  "UNLINKED",
  /** Unlinked before it had ever connected. */
  "NOT_LINKED",
  /** Another phone read the code. This one was not connected. */
  "WRONG_PHONE",
  /** Nobody used the code in time. */
  "EXPIRED",
  /** The number connected first in another agent or as somebody's own, so it is not connected here. */
  "IN_USE",
  /** The number is of a person who talks with this agent, so it is not connected here. */
  "OF_A_PERSON",
  /** The agent is turned off, and its number with it. */
  "TURNED_OFF",
]);
export type NumberState = z.infer<typeof NumberStateSchema>;

/**
 * Connects the number, connects it again or changes it. It is a phone with its country code, typed with or without the
 * ninth digit in Brazil. A number belongs to the agent from the first time that it connects.
 *
 * Refused with `number_invalid` when it is no phone, `number_in_use` when it already connected somewhere else,
 * `number_is_contact` when a person who talks with the agent has it, and `agent_turned_off` while the agent is off.
 *
 * Connecting, changing, disconnecting and releasing are refused with `number_managed_by_operator` when the agent
 * was not created through the API: whoever operates the Runtime takes care of its number.
 */
export const ConnectNumberSchema = z.strictObject({ number: z.string().max(40).regex(/\S/u) });
export type ConnectNumber = z.infer<typeof ConnectNumberSchema>;

const agentNumberFields = {
  /** With a plus sign and the country code: as it was typed until it connects, and then as WhatsApp has it. */
  number: z.e164().nullable(),
  /** When it stopped being connected. Null while it is connected, and for one that never was. */
  since: UtcInstantSchema.nullable(),
  /**
   * The image of the QR code, as a `data:image/png;base64,` address. Only while it waits for the phone. It is a
   * credential that changes by itself: show it and keep it nowhere.
   */
  qr: z.string().startsWith("data:image/png;base64,").nullable(),
  /**
   * The code to type on the phone, only while it waits for it. Null while it is being prepared or when none came. When
   * WhatsApp refuses a code, only the phone says so, so always offer the QR code beside it. It is a credential too.
   */
  pairingCode: z.string().min(1).nullable(),
  /** The last 4 digits of the wrong phone that read the code; null when it could not be read. */
  wrongPhoneEnding: z.string().regex(/^\d{4}$/u).nullable(),
};

/** The number of an agent as it is now. The codes in it come straight from WhatsApp, and the Runtime keeps none. */
export const AgentNumberSchema = z.strictObject({ ...agentNumberFields, state: NumberStateSchema });
export type AgentNumber = z.infer<typeof AgentNumberSchema>;

/** The number after connecting, changing or releasing it. A released one is the agent's no more: its state is `NONE`. */
export const ConnectedNumberSchema = z.strictObject({
  ...agentNumberFields,
  state: NumberStateSchema,
  /**
   * Set when the number was changed or released and its phone could not be unlinked: ask the person to remove the device there.
   * It comes only in this answer. The name is how the phone lists the device, or null when it is not known.
   */
  oldDevice: z.strictObject({ name: NameSchema.nullable() }).nullable(),
});
export type ConnectedNumber = z.infer<typeof ConnectedNumberSchema>;

const receivedNumberFields = {
  number: z.string().nullable(),
  state: NumberStateSchema.or(UnknownValueSchema),
  since: UtcInstantSchema.nullable(),
  qr: z.string().nullable(),
  pairingCode: z.string().nullable(),
  wrongPhoneEnding: z.string().nullable(),
};

export const ReceivedAgentNumberSchema = z.object(receivedNumberFields);
export type ReceivedAgentNumber = z.infer<typeof ReceivedAgentNumberSchema>;

export const ReceivedConnectedNumberSchema = z.object({
  ...receivedNumberFields,
  oldDevice: z.object({ name: z.string().nullable() }).nullable(),
});
export type ReceivedConnectedNumber = z.infer<typeof ReceivedConnectedNumberSchema>;

/** The numbers of the platform that stopped, of every tenant, in pages. */
export const ListStoppedNumbersSchema = z.strictObject({ after: CursorSchema.optional() });
export type ListStoppedNumbers = z.infer<typeof ListStoppedNumbersSchema>;

/** A number that had connected and is not connected now, of an agent that is not turned off. It does not say the phone. */
export const StoppedNumberSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  tenantName: NameSchema,
  externalAgentId: ExternalIdSchema,
  agentName: NameSchema,
  state: NumberStateSchema,
  /** When it stopped being connected; null when that is not known. */
  since: UtcInstantSchema.nullable(),
});
export type StoppedNumber = z.infer<typeof StoppedNumberSchema>;

/**
 * The answer to ListStoppedNumbers. A page is of some agents, whether their numbers stopped or not, so one without
 * numbers may have others after it. Only a null cursor ends the list.
 */
export const StoppedNumberPageSchema = z.strictObject({
  numbers: z.array(StoppedNumberSchema),
  next: CursorSchema.nullable(),
});
export type StoppedNumberPage = z.infer<typeof StoppedNumberPageSchema>;

export const ReceivedStoppedNumberPageSchema = z.object({
  numbers: z.array(z.object({
    externalTenantId: z.string(),
    tenantName: z.string(),
    externalAgentId: z.string(),
    agentName: z.string(),
    state: NumberStateSchema.or(UnknownValueSchema),
    since: UtcInstantSchema.nullable(),
  })),
  next: CursorSchema.nullable(),
});
export type ReceivedStoppedNumberPage = z.infer<typeof ReceivedStoppedNumberPageSchema>;
