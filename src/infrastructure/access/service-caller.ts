import type { z } from "zod";
import {
  type InstructionRun,
  InstructionRunSchema,
} from "../../domain/entities/contract/application-capability.ts";
import { GroupIdSchema } from "../../domain/entities/contract/group.ts";
import { ExternalIdSchema, UnknownValueSchema } from "../../domain/entities/contract/values.ts";
import { CallerHeaderInvalid } from "../../domain/exceptions/access/caller-header-invalid.ts";
import { CallerRefused } from "../../domain/exceptions/access/caller-refused.ts";

/** The headers of a call, such as the `Headers` of a request. */
export type CallHeaders = Pick<Headers, "get">;

/** Who made the call, as its verified access says. */
export interface VerifiedCaller
{
  /** What the `AccessVerifier` returned. */
  readonly applicationId: string;
  /** Whether the service was set to trust this caller to ask for any application, as it trusts Envoy. */
  readonly trusted: boolean;
}

/** For whom a call to a service is made, in the application's own ids. */
export interface ServiceCaller
{
  readonly applicationId: string;
  readonly tenantId: string;
  /** Absent when the call is on nobody's behalf. It is Envoy's id for a person without one of the application. */
  readonly personId?: string;
  /** Only in a group's conversation. */
  readonly groupId?: string;
  /** The kind of Envoy's run that calls; UNKNOWN for one that this version does not know. */
  readonly run?: InstructionRun | "UNKNOWN";
}

const ReceivedRunSchema = InstructionRunSchema.or(UnknownValueSchema);

/** Undefined when the header was not sent. Its text travels percent-encoded, and its size counts once decoded. */
function readHeader<Value>(headers: CallHeaders, name: string, schema: z.ZodType<Value>): Value | undefined
{
  const sent = headers.get(name);
  if (sent === null) return undefined;
  let text: string;
  try
  {
    text = decodeURIComponent(sent);
  }
  catch
  {
    throw new CallerHeaderInvalid(name);
  }
  const read = schema.safeParse(text);
  if (!read.success) throw new CallerHeaderInvalid(name);
  return read.data;
}

/**
 * Reads for whom a call is made. Only a trusted caller names another application; any other one is the application of
 * its access, named in the header or not. Throws `CallerRefused` or `CallerHeaderInvalid`.
 */
export function readServiceCaller(headers: CallHeaders, caller: VerifiedCaller): ServiceCaller
{
  const named = readHeader(headers, "x-envoy-application", ExternalIdSchema);
  if (named === undefined && caller.trusted) throw new CallerHeaderInvalid("x-envoy-application");
  if (named !== undefined && named !== caller.applicationId && !caller.trusted) throw new CallerRefused();
  const tenantId = readHeader(headers, "x-envoy-tenant", ExternalIdSchema);
  if (tenantId === undefined) throw new CallerHeaderInvalid("x-envoy-tenant");
  const personId = readHeader(headers, "x-envoy-person", ExternalIdSchema);
  const groupId = readHeader(headers, "x-envoy-group", GroupIdSchema);
  const run = readHeader(headers, "x-envoy-run", ReceivedRunSchema);
  return {
    applicationId: named ?? caller.applicationId,
    tenantId,
    ...(personId === undefined ? {} : { personId }),
    ...(groupId === undefined ? {} : { groupId }),
    ...(run === undefined ? {} : { run }),
  };
}
