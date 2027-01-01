import { z } from "zod";
import { WebContextIdSchema } from "../../domain/entities/contract/bounded-json.ts";
import { GroupIdSchema } from "../../domain/entities/contract/group.ts";
import {
  type InstructionRun,
  InstructionRunSchema,
} from "../../domain/entities/contract/platform-capability.ts";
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
  readonly platformId: string;
  /** Whether the service was set to trust this caller to ask for any platform, as it trusts the Runtime. */
  readonly trusted: boolean;
}

/** For whom a call to a service is made, in the platform's own ids. */
export interface ServiceCaller
{
  readonly platformId: string;
  /**
   * The customer that the agent belongs to. Absent when the call came with the headers of an earlier version, which do
   * not say it: a service that keeps anything by tenant refuses that call.
   */
  readonly tenantId?: string;
  readonly agentId: string;
  /** Absent when the call is on nobody's behalf. It is the Runtime's id for a person without one of the platform. */
  readonly personId?: string;
  /** The person's IANA time zone. */
  readonly timeZone?: string;
  /** The groups of the person, in a private call. An empty list says none; without it, they were not told. */
  readonly personGroupIds?: readonly string[];
  /** Only in a group's conversation. */
  readonly groupId?: string;
  /**
   * The Runtime's own ids of the person, of their groups and of the group, which are never an id of the platform's. Only
   * a trusted caller gives them: a service that keeps something for one of them alone goes by these. In a group's
   * conversation, what is kept for the person must not be shown, and there is no `runtimePersonGroupIds`.
   */
  readonly runtimePersonId?: string;
  /** In a private conversation, which an empty list is one of. Without it, where the person is was not told. */
  readonly runtimePersonGroupIds?: readonly string[];
  readonly runtimeGroupId?: string;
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
   * The `id` of the context that your page sent with what the run answers. The Runtime fills it in, never the model.
   * Check that the person may see what it names, as in any other call.
   */
  readonly contextId?: string;
  /**
   * The person may see all that the agent has. The Runtime says so only in a private conversation, when the current
   * person is in the agent's agentDataPeople, and never in a group's run.
   */
  readonly agentAccess?: true;
}

/** For whom the platform's own code calls a service: a customer as a whole or, with `agentId`, one of its agents. */
export interface PlatformCaller extends Omit<ServiceCaller, "agentId">
{
  readonly agentId?: string;
}

const maximumIds = 256;
const ReceivedRunSchema = InstructionRunSchema.or(UnknownValueSchema);
const WorkIdSchema = z.uuidv7();
const MessageIdSchema = z.uuidv7();
const RuntimeIdSchema = z.uuid();
const RuntimeIdsSchema = z.array(RuntimeIdSchema).max(maximumIds);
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

type CalledAgent = Pick<ServiceCaller, "platformId" | "tenantId" | "agentId" | "agentAccess">;
type CalledTenant = Pick<PlatformCaller, "platformId" | "tenantId" | "agentId" | "agentAccess">;

/** Only the exact word gives access. Anything else gives none, and is no error. */
function readAccess(headers: CallHeaders, name: string): Pick<ServiceCaller, "agentAccess">
{
  return headers.get(name) === "true" ? { agentAccess: true } : {};
}

function required(headers: CallHeaders, name: string): string
{
  const value = readHeader(headers, name, ExternalIdSchema);
  if (value === undefined) throw new CallerHeaderInvalid(name);
  return value;
}

/**
 * The headers before 0.4.0: `x-jarvix-application` was the platform, `x-jarvix-tenant` was the agent, and
 * `x-jarvix-tenant-access` was the access to all that the agent has.
 */
function readEarlierAgent(headers: CallHeaders, caller: VerifiedCaller): CalledAgent
{
  const named = readHeader(headers, "x-jarvix-application", ExternalIdSchema);
  if (named === undefined && caller.trusted) throw new CallerHeaderInvalid("x-jarvix-application");
  return {
    platformId: named ?? caller.platformId,
    agentId: required(headers, "x-jarvix-tenant"),
    ...readAccess(headers, "x-jarvix-tenant-access"),
  };
}

/**
 * `x-jarvix-tenant` changed its meaning, so the other two say which headers the call has. With any of them, the platform
 * and the tenant are needed: the agent is never read as its tenant, nor the tenant as its agent. The earlier
 * `x-jarvix-tenant-access` gives nothing here, where it would name the whole customer.
 */
function readTenant(headers: CallHeaders, caller: VerifiedCaller): CalledTenant
{
  const names = ["x-jarvix-platform", "x-jarvix-agent"];
  if (names.every((name) => headers.get(name) === null)) return readEarlierAgent(headers, caller);
  const platformId = required(headers, "x-jarvix-platform");
  const earlier = readHeader(headers, "x-jarvix-application", ExternalIdSchema);
  if (earlier !== undefined && earlier !== platformId) throw new CallerHeaderInvalid("x-jarvix-application");
  const agentId = readHeader(headers, "x-jarvix-agent", ExternalIdSchema);
  return {
    platformId,
    tenantId: required(headers, "x-jarvix-tenant"),
    ...(agentId === undefined ? {} : { agentId }),
    ...readAccess(headers, "x-jarvix-agent-access"),
  };
}

function readAgent(headers: CallHeaders, caller: VerifiedCaller): CalledAgent
{
  const { agentId, ...called } = readTenant(headers, caller);
  if (agentId === undefined) throw new CallerHeaderInvalid("x-jarvix-agent");
  return { ...called, agentId };
}

type RuntimeIds = Pick<ServiceCaller, "runtimePersonId" | "runtimePersonGroupIds" | "runtimeGroupId">;

function readRuntimeIds(headers: CallHeaders): RuntimeIds
{
  const runtimePersonId = readHeader(headers, "x-jarvix-runtime-person", RuntimeIdSchema);
  const runtimePersonGroupIds = readIds(headers, "x-jarvix-runtime-person-groups", RuntimeIdsSchema);
  const runtimeGroupId = readHeader(headers, "x-jarvix-runtime-group", RuntimeIdSchema);
  return {
    ...(runtimePersonId === undefined ? {} : { runtimePersonId }),
    ...(runtimePersonGroupIds === undefined ? {} : { runtimePersonGroupIds }),
    ...(runtimeGroupId === undefined ? {} : { runtimeGroupId }),
  };
}

function readCall<Called extends CalledTenant>(
  headers: CallHeaders,
  caller: VerifiedCaller,
  called: Called,
): Called & Omit<PlatformCaller, keyof CalledTenant>
{
  if (called.platformId !== caller.platformId && !caller.trusted) throw new CallerRefused();
  const personId = readHeader(headers, "x-jarvix-person", ExternalIdSchema);
  const timeZone = readHeader(headers, "x-jarvix-time-zone", TimeZoneSchema);
  const personGroupIds = readIds(headers, "x-jarvix-person-groups", GroupIdsSchema);
  const groupId = readHeader(headers, "x-jarvix-group", GroupIdSchema);
  const groupMemberIds = readIds(headers, "x-jarvix-group-members", PersonIdsSchema);
  const run = readHeader(headers, "x-jarvix-run", ReceivedRunSchema);
  const workId = readHeader(headers, "x-jarvix-work", WorkIdSchema);
  const messageId = readHeader(headers, "x-jarvix-message", MessageIdSchema);
  const contextId = readHeader(headers, "x-jarvix-context-id", WebContextIdSchema);
  return {
    ...called,
    ...(caller.trusted ? readRuntimeIds(headers) : {}),
    ...(personId === undefined ? {} : { personId }),
    ...(timeZone === undefined ? {} : { timeZone }),
    ...(personGroupIds === undefined ? {} : { personGroupIds }),
    ...(groupId === undefined ? {} : { groupId }),
    ...(groupMemberIds === undefined ? {} : { groupMemberIds }),
    ...(run === undefined ? {} : { run }),
    ...(workId === undefined ? {} : { workId }),
    ...(messageId === undefined ? {} : { messageId }),
    ...(contextId === undefined ? {} : { contextId }),
  };
}

/**
 * Reads for whom a call is made. Only a trusted caller names another platform; any other one is the platform of its
 * access. Throws `CallerRefused` or `CallerHeaderInvalid`.
 */
export function readServiceCaller(headers: CallHeaders, caller: VerifiedCaller): ServiceCaller
{
  return readCall(headers, caller, readAgent(headers, caller));
}

/**
 * As `readServiceCaller`, for the address of a service that only the platform's own code calls. There the agent may be
 * missing, which says that the call is for the whole customer. Where a model's calls arrive, use `readServiceCaller`.
 */
export function readPlatformCaller(headers: CallHeaders, caller: VerifiedCaller): PlatformCaller
{
  return readCall(headers, caller, readTenant(headers, caller));
}
