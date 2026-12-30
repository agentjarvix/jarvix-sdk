import { z } from "zod";
import { ExternalIdSchema, NameSchema, TimeZoneSchema, UnknownValueSchema } from "./values.ts";

export const ChannelSchema = z.enum(["WHATSAPP", "WEB"]);

const AddressTextSchema = z.string().max(320).regex(/\S/u);

export const AddressSchema = z.strictObject({ channel: ChannelSchema, address: AddressTextSchema });
export type Address = z.infer<typeof AddressSchema>;

export const ReceivedAddressSchema = z.object({
  channel: ChannelSchema.or(UnknownValueSchema),
  address: z.string(),
});
export type ReceivedAddress = z.infer<typeof ReceivedAddressSchema>;

/** Addresses that are the same person, because the application says so. */
export const AddressesSchema = z.array(AddressSchema).min(1).max(10);

/** A person by the application's own id, or by the Runtime's when the application has none. */
export const PersonReferenceSchema = z.union([
  z.strictObject({ externalPersonId: ExternalIdSchema }),
  z.strictObject({ personId: z.uuidv7() }),
]);
export type PersonReference = z.infer<typeof PersonReferenceSchema>;

export const ReceivedPersonReferenceSchema = z.union([
  z.object({ externalPersonId: z.string() }),
  z.object({ personId: z.uuidv7() }),
]);
export type ReceivedPersonReference = z.infer<typeof ReceivedPersonReferenceSchema>;

const personFields = {
  name: NameSchema.optional(),
  /** Without one, the tenant's applies. */
  timeZone: TimeZoneSchema.optional(),
  addresses: AddressesSchema.optional(),
};

/** A person as the application describes them. */
export const PersonSchema = z.union([
  z.strictObject({ externalPersonId: ExternalIdSchema, ...personFields }),
  z.strictObject({ personId: z.uuidv7(), ...personFields }),
]);
export type Person = z.infer<typeof PersonSchema>;

const receivedPersonFields = {
  name: z.string().optional(),
  timeZone: z.string().optional(),
  addresses: z.array(ReceivedAddressSchema).optional(),
};

export const ReceivedPersonSchema = z.union([
  z.object({ externalPersonId: z.string(), ...receivedPersonFields }),
  z.object({ personId: z.uuidv7(), ...receivedPersonFields }),
]);
export type ReceivedPerson = z.infer<typeof ReceivedPersonSchema>;

export function hasDistinctPeople(people: readonly PersonReference[]): boolean
{
  const identities = people.map((person) =>
    "personId" in person ? `runtime:${person.personId}` : `application:${person.externalPersonId}`
  );
  return new Set(identities).size === identities.length;
}

const knownPersonFields = {
  /** The Runtime's own id. */
  personId: z.uuidv7(),
  /** Null when the application gave none, such as for someone from outside who wrote first. */
  externalPersonId: z.string().nullable(),
  name: z.string().nullable(),
};

/** A person as the Runtime knows them, with the address used in the matter at hand. */
export const KnownPersonSchema = z.strictObject({ ...knownPersonFields, address: AddressSchema });
export type KnownPerson = z.infer<typeof KnownPersonSchema>;

export const ReceivedKnownPersonSchema = z.object({ ...knownPersonFields, address: ReceivedAddressSchema });
export type ReceivedKnownPerson = z.infer<typeof ReceivedKnownPersonSchema>;

const personProfileFields = {
  /** The Runtime's own id. */
  personId: z.uuidv7(),
  /** Null when the application gave none. */
  externalPersonId: z.string().nullable(),
  name: z.string().nullable(),
  /** Null when the tenant's applies. */
  timeZone: z.string().nullable(),
  /** Absent when the Runtime did not say. */
  registered: z.boolean().optional(),
};

/** What a person goes by and the time zone they use, as the Runtime keeps them. */
export const PersonProfileSchema = z.strictObject(personProfileFields);
export type PersonProfile = z.infer<typeof PersonProfileSchema>;

export const ReceivedPersonProfileSchema = z.object(personProfileFields);
export type ReceivedPersonProfile = z.infer<typeof ReceivedPersonProfileSchema>;
