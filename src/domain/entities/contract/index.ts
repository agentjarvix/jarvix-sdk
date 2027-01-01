/**
 * The integration contract of the Runtime, the same through its API, MCP and A2A.
 *
 * What an app sends is strict: an unknown field is refused. What the Runtime sends has two schemas: the strict one is
 * the Runtime's, and the one that starts with Received is the app's, which accepts what a newer Runtime added. Between
 * two versions with the same first two numbers, the contract only grows, and a new field is optional.
 */
export * from "./agent-number.ts";
export {
  AgentDataPeopleSchema,
  type AgentStatus,
  AgentStatusSchema,
  AnsweredPeopleSchema,
  type Answers,
  AnswersSchema,
  type ApprovalRequirement,
  ApprovalRequirementSchema,
  type ChangeAgent,
  ChangeAgentSchema,
  type ContactHours,
  ContactHoursSchema,
  type CreateAgent,
  type CreateAgentInput,
  CreateAgentSchema,
  GroupSpeaksBySelfSchema,
  GroupWorkDecidedBySchema,
  MaximumActiveContactsSchema,
  MemoryExcludedSubjectsSchema,
  type NotFoundPlace,
  NotFoundPlaceSchema,
  type Personality,
  PersonalitySchema,
  type SpeaksFor,
  SpeaksForSchema,
  type SpendingLimitPeriod,
  SpendingLimitPeriodSchema,
} from "./agent-settings.ts";
export * from "./agent.ts";
export * from "./app.ts";
export { CapabilitySettingsSchema, ResultSchemaSchema } from "./bounded-json.ts";
export * from "./calls.ts";
export * from "./capability-settings.ts";
export * from "./group.ts";
export * from "./knowledge-source.ts";
export * from "./message.ts";
export * from "./outbox-event.ts";
export * from "./outcome.ts";
export {
  type Address,
  AddressSchema,
  ChannelSchema,
  type KnownPerson,
  KnownPersonSchema,
  type Person,
  type PersonProfile,
  PersonProfileSchema,
  type PersonReference,
  PersonReferenceSchema,
  PersonSchema,
  type ReceivedAddress,
  ReceivedAddressSchema,
  type ReceivedKnownPerson,
  ReceivedKnownPersonSchema,
  type ReceivedPerson,
  type ReceivedPersonProfile,
  ReceivedPersonProfileSchema,
  type ReceivedPersonReference,
  ReceivedPersonReferenceSchema,
  ReceivedPersonSchema,
} from "./person.ts";
export * from "./platform-action.ts";
export * from "./platform-capability.ts";
export * from "./platform.ts";
export * from "./proposed-action.ts";
export * from "./request.ts";
export * from "./rule.ts";
export * from "./site.ts";
export * from "./study.ts";
export * from "./team.ts";
export * from "./tenant.ts";
export * from "./web-channel.ts";
export * from "./work.ts";
