import { z } from "zod";
import { SpendingLimitPeriodSchema, SpendingLimitSchema } from "./agent-settings.ts";
import { AddressSchema, ReceivedAddressSchema } from "./person.ts";
import { TeamAddressesSchema } from "./team.ts";
import {
  CursorSchema,
  ExternalIdSchema,
  NameSchema,
  UnknownValueSchema,
  UtcInstantSchema,
} from "./values.ts";

/** An owner of the business. The agent that they wrote to first knows them already, and introduces itself to none. */
export const TenantOwnerSchema = z.strictObject({
  /** The platform's own id for the person, the same with each agent of the tenant. */
  externalPersonId: ExternalIdSchema,
  name: NameSchema.optional(),
  addresses: TeamAddressesSchema,
});
export type TenantOwner = z.infer<typeof TenantOwnerSchema>;

const OwnersSchema = z.array(TenantOwnerSchema).max(50).refine(
  (owners) => new Set(owners.map(({ externalPersonId }) => externalPersonId)).size === owners.length,
  "An owner is listed once.",
);

/**
 * Creates a tenant: a customer of the platform, such as a business. Its agents share what it knows, its rules, its team,
 * its apps and what it spends, and nothing else.
 */
export const CreateTenantSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema,
  owners: OwnersSchema.optional(),
  /**
   * Once the models and the machines cost this much for all of its agents together, nothing new starts: a message is kept without an
   * answer, and a request for new work is refused with 409 `spending_limit_reached`. Work in progress is finished, so
   * the cost may go beyond it. Only the platform says it: an app of the tenant gets 403 `only_platform`.
   */
  spendingLimitUsd: SpendingLimitSchema.optional(),
  spendingLimitPeriod: SpendingLimitPeriodSchema.optional(),
});
export type CreateTenant = z.infer<typeof CreateTenantSchema>;

/**
 * Only what changes in a tenant. The owners that are sent take the place of the earlier ones, and whoever leaves them
 * stays in the team's list if they were on it. No agent of the tenant recognizes the number of whoever left, nor the
 * earlier number of whoever changed it. An address that is already of someone in the team makes them an owner. Null removes
 * a field.
 */
export const ChangeTenantSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema.optional(),
  owners: OwnersSchema.nullable().optional(),
  /** As in CreateTenant. */
  spendingLimitUsd: SpendingLimitSchema.nullable().optional(),
  /** Without it, a maximum that is sent is TOTAL. */
  spendingLimitPeriod: SpendingLimitPeriodSchema.optional(),
}).refine((change) => Object.keys(change).length > 1, "A change says what changes.");
export type ChangeTenant = z.infer<typeof ChangeTenantSchema>;

/** A tenant as the Runtime answers it. */
export const TenantSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  name: NameSchema,
  /** Whoever confirmed first comes first. An operator reads no address of theirs: the list of each one is empty. */
  owners: z.array(TenantOwnerSchema.extend({ addresses: z.array(AddressSchema).max(10) })),
  /** Null when it has no maximum. */
  spendingLimitUsd: SpendingLimitSchema.nullable(),
  spendingLimitPeriod: SpendingLimitPeriodSchema,
  /**
   * What the models and the machines cost for all of its agents since its first day, in US dollars, each use at the price
   * it had when it was made. It may be more than the maximum, and erasing a person or an agent does not lower it.
   */
  spentUsd: z.number().nonnegative(),
  /** The part of it since the month began, in UTC. */
  spentThisMonthUsd: z.number().nonnegative(),
  createdAt: UtcInstantSchema,
});
export type Tenant = z.infer<typeof TenantSchema>;

export const ReceivedTenantSchema = z.object({
  externalTenantId: z.string(),
  name: z.string(),
  owners: z.array(
    z.object({
      externalPersonId: z.string(),
      name: z.string().optional(),
      addresses: z.array(ReceivedAddressSchema),
    }),
  ),
  spendingLimitUsd: z.number().nullable(),
  /** This and what was spent in the month are undefined from a Runtime of 0.6.0, which does not say them. */
  spendingLimitPeriod: SpendingLimitPeriodSchema.or(UnknownValueSchema).optional(),
  spentUsd: z.number(),
  spentThisMonthUsd: z.number().optional(),
  createdAt: UtcInstantSchema,
});
export type ReceivedTenant = z.infer<typeof ReceivedTenantSchema>;

/** The tenants of the platform, in pages. */
export const ListTenantsSchema = z.strictObject({ after: CursorSchema.optional() });
export type ListTenants = z.infer<typeof ListTenantsSchema>;

/** The answer to ListTenants. A null cursor ends the list. */
export const TenantPageSchema = z.strictObject({
  tenants: z.array(z.strictObject({
    externalTenantId: ExternalIdSchema,
    name: NameSchema,
    /** As in Tenant. */
    spendingLimitUsd: SpendingLimitSchema.nullable(),
    spendingLimitPeriod: SpendingLimitPeriodSchema,
    spentUsd: z.number().nonnegative(),
    spentThisMonthUsd: z.number().nonnegative(),
  })),
  next: CursorSchema.nullable(),
});
export type TenantPage = z.infer<typeof TenantPageSchema>;

export const ReceivedTenantPageSchema = z.object({
  tenants: z.array(z.object({
    externalTenantId: z.string(),
    name: z.string(),
    /** These are undefined from a Runtime of 0.6.0, which does not say them here. */
    spendingLimitUsd: z.number().nullable().optional(),
    spendingLimitPeriod: SpendingLimitPeriodSchema.or(UnknownValueSchema).optional(),
    spentUsd: z.number().optional(),
    spentThisMonthUsd: z.number().optional(),
  })),
  next: CursorSchema.nullable(),
});
export type ReceivedTenantPage = z.infer<typeof ReceivedTenantPageSchema>;
