/**
 * The integration contract of the Runtime, the same through its API, MCP and A2A.
 *
 * What an application sends is strict: an unknown field is refused. What the Runtime sends has two schemas: the strict
 * one is the Runtime's, and the one that starts with Received is the application's, which accepts what a newer Runtime
 * added. The contract only grows, and a new field is always optional.
 */
export * from "./application-action.ts";
export * from "./application-capability.ts";
export * from "./application.ts";
export { CapabilitySettingsSchema, ResultSchemaSchema } from "./bounded-json.ts";
export * from "./calls.ts";
export * from "./capability-settings.ts";
export * from "./connection.ts";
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
export * from "./proposed-action.ts";
export * from "./request.ts";
export * from "./rule.ts";
export * from "./study.ts";
export * from "./team.ts";
export * from "./tenant-number.ts";
export {
  type Answers,
  AnswersSchema,
  type ApprovalRequirement,
  ApprovalRequirementSchema,
  type ChangeTenantOwnSettings,
  ChangeTenantOwnSettingsSchema,
  type ChangeTenantSettings,
  ChangeTenantSettingsSchema,
  type ContactHours,
  ContactHoursSchema,
  GroupSpeaksBySelfSchema,
  GroupWorkDecidedBySchema,
  MaximumActiveContactsSchema,
  MemoryExcludedSubjectsSchema,
  type NotFoundPlace,
  NotFoundPlaceSchema,
  type Personality,
  PersonalitySchema,
  TenantDataPeopleSchema,
  type TenantOwnSettings,
  TenantOwnSettingsSchema,
  type TenantSettings,
  type TenantSettingsInput,
  TenantSettingsSchema,
  TenantStatusSchema,
} from "./tenant-settings.ts";
export * from "./tenant.ts";
export * from "./web-channel.ts";
export * from "./work.ts";
