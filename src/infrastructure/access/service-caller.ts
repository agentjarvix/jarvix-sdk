import { z } from "zod";
import {
  type InstructionRun,
  InstructionRunSchema,
} from "../../domain/entities/contract/application-capability.ts";
import { GroupIdSchema } from "../../domain/entities/contract/group.ts";
import {
  ExternalIdSchema,
  TimeZoneSchema,
  UnknownValueSchema,
} from "../../domain/entities/contract/values.ts";
import { CallerHeaderInvalid } from "../../domain/exceptions/access/caller-header-invalid.ts";
import { CallerRefused } from "../../domain/exceptions/access/caller-refused.ts";

/** The headers of a call, such as the `Headers` of a request. */
export type CallHeaders = Pick<Headers, "get">;

/** Who made the call, as its verified access says. */
export interface VerifiedCaller
{
  /** What the `AccessVerifier` returned. */
  readonly applicationId: string;
  /** Whether the service was set to trust this caller to ask for any application, as it trusts the Runtime. */
  readonly trusted: boolean;
}

/** For whom a call to a service is made, in the application's own ids. */
export interface ServiceCaller
{
  readonly applicationId: string;
  readonly tenantId: string;
  /** Absent when the call is on nobody's behalf. It is the Runtime's id for a person without one of the application. */
  readonly personId?: string;
  /** The person's IANA time zone. */
  readonly timeZone?: string;
  /** The groups of the person, in a private call. An empty list says none; without it, they were not told. */
  readonly personGroupIds?: readonly string[];
  /** Only in a group's conversation. */
  readonly groupId?: string;
  /** The people of that group, in a group's call, each by the same id as `personId`. */
  readonly groupMemberIds?: readonly string[];
  /** The kind of the Runtime's run that calls; UNKNOWN for one that this version does not know. */
  readonly run?: InstructionRun | "UNKNOWN";
  /** The piece of work that the call is part of. It says nothing of what the caller may see. */
  readonly workId?: string;
  /**
   * The message of the person that this run answers. A run that nothing they wrote woke, such as a timer's, has none.
   */
  readonly messageId?: string;
  /**
   * The person may see the data of the whole tenant. The Runtime says so only in a private conversation, when the
   * current person is in the tenant's tenantDataPeople, and never in a group's run.
   */
  readonly tenantAccess?: true;
}

const maximumIds = 256;
const ReceivedRunSchema = InstructionRunSchema.or(UnknownValueSchema);
const WorkIdSchema = z.uuidv7();
const MessageIdSchema = z.uuidv7();
const GroupIdsSchema = z.array(GroupIdSchema).max(maximumIds);
const PersonIdsSchema = z.array(ExternalIdSchema).max(maximumIds);

function decoded(name: string, sent: string): string
{
  try
  {
    return decodeURIComponent(sent);
  }
  catch
  {
    throw new CallerHeaderInvalid(name);
  }
}

function valid<Value>(name: string, value: unknown, schema: z.ZodType<Value>): Value
{
  const read = schema.safeParse(value);
  if (!read.success) throw new CallerHeaderInvalid(name);
  return read.data;
}

/** Undefined when the header was not sent. Its text travels percent-encoded, and its size counts once decoded. */
function readHeader<Value>(headers: CallHeaders, name: string, schema: z.ZodType<Value>): Value | undefined
{
  const sent = headers.get(name);
  return sent === null ? undefined : valid(name, decoded(name, sent), schema);
}

/** As `readHeader`, for ids separated by commas, each one percent-encoded. An empty header is an empty list. */
function readIds(
  headers: CallHeaders,
  name: string,
  schema: z.ZodType<readonly string[]>,
): readonly string[] | undefined
{
  const sent = headers.get(name);
  if (sent === null) return undefined;
  const ids = sent === "" ? [] : sent.split(",").map((id) => decoded(name, id.trim()));
  return valid(name, ids, schema);
}

/**
 * Reads for whom a call is made. Only a trusted caller names another application; any other one is the application of
 * its access, named in the header or not. Throws `CallerRefused` or `CallerHeaderInvalid`.
 */
export function readServiceCaller(headers: CallHeaders, caller: VerifiedCaller): ServiceCaller
{
  const named = readHeader(headers, "x-jarvix-application", ExternalIdSchema);
  if (named === undefined && caller.trusted) throw new CallerHeaderInvalid("x-jarvix-application");
  if (named !== undefined && named !== caller.applicationId && !caller.trusted) throw new CallerRefused();
  const tenantId = readHeader(headers, "x-jarvix-tenant", ExternalIdSchema);
  if (tenantId === undefined) throw new CallerHeaderInvalid("x-jarvix-tenant");
  const personId = readHeader(headers, "x-jarvix-person", ExternalIdSchema);
  const timeZone = readHeader(headers, "x-jarvix-time-zone", TimeZoneSchema);
  const personGroupIds = readIds(headers, "x-jarvix-person-groups", GroupIdsSchema);
  const groupId = readHeader(headers, "x-jarvix-group", GroupIdSchema);
  const groupMemberIds = readIds(headers, "x-jarvix-group-members", PersonIdsSchema);
  const run = readHeader(headers, "x-jarvix-run", ReceivedRunSchema);
  const workId = readHeader(headers, "x-jarvix-work", WorkIdSchema);
  const messageId = readHeader(headers, "x-jarvix-message", MessageIdSchema);
  return {
    applicationId: named ?? caller.applicationId,
    tenantId,
    ...(personId === undefined ? {} : { personId }),
    ...(timeZone === undefined ? {} : { timeZone }),
    ...(personGroupIds === undefined ? {} : { personGroupIds }),
    ...(groupId === undefined ? {} : { groupId }),
    ...(groupMemberIds === undefined ? {} : { groupMemberIds }),
    ...(run === undefined ? {} : { run }),
    ...(workId === undefined ? {} : { workId }),
    ...(messageId === undefined ? {} : { messageId }),
    // Anything else gives no access, and is no error.
    ...(headers.get("x-jarvix-tenant-access") === "true" ? { tenantAccess: true } : {}),
  };
}
