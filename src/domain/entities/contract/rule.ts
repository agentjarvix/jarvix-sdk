import { z } from "zod";
import {
  ExternalIdSchema,
  ShortTextSchema,
  UnknownValueSchema,
  UsedByAgentsSchema,
  UtcInstantSchema,
} from "./values.ts";

/** Where a rule came from: a study, whose statement the owner confirmed, or the owner's own words. */
export const RuleOriginSchema = z.enum(["STUDY", "OWNER"]);
export type RuleOrigin = z.infer<typeof RuleOriginSchema>;

const ruleFields = {
  ruleId: z.uuidv7(),
  text: z.string(),
  /** The words of the source that the rule was written from; null for one of the owner's own. */
  quote: z.string().nullable(),
  /** Where those words are; null for one of the owner's own. */
  address: z.string().nullable(),
  /** The agents that it holds for. One of a study holds for the agents that its source is for. */
  externalAgentIds: z.array(z.string()).nullable(),
  /** When the owner confirmed it, or wrote it. */
  confirmedAt: UtcInstantSchema,
  /** Whether the owner's words took the place of what the study wrote, so that the source may say something else. */
  corrected: z.boolean().optional(),
};

/** A rule of the business that the owner confirmed. Its agents always have it, with nothing to search. */
export const RuleSchema = z.strictObject({ ...ruleFields, origin: RuleOriginSchema });
export type Rule = z.infer<typeof RuleSchema>;

/** The rules in force, the oldest first. */
export const RuleListSchema = z.strictObject({ rules: z.array(RuleSchema) });
export type RuleList = z.infer<typeof RuleListSchema>;

export const ReceivedRuleListSchema = z.object({
  rules: z.array(z.object({ ...ruleFields, origin: RuleOriginSchema.or(UnknownValueSchema) })),
});
export type ReceivedRuleList = z.infer<typeof ReceivedRuleListSchema>;

/** Adds a rule in the owner's own words, which holds at once. */
export const AddRuleSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  text: ShortTextSchema,
  externalAgentIds: UsedByAgentsSchema.default(null),
});
export type AddRule = z.infer<typeof AddRuleSchema>;

export const AddedRuleSchema = z.strictObject({ ruleId: z.uuidv7() });
export type AddedRule = z.infer<typeof AddedRuleSchema>;

export const ReceivedAddedRuleSchema = z.object({ ruleId: z.uuidv7() });
export type ReceivedAddedRule = z.infer<typeof ReceivedAddedRuleSchema>;

/** Changes the words of a rule, the agents that it holds for, or both. It still says where it came from. */
export const ChangeRuleSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  ruleId: z.uuidv7(),
  text: ShortTextSchema.optional(),
  externalAgentIds: UsedByAgentsSchema.optional(),
}).refine((change) => Object.keys(change).length > 2, "A change says what changes.");
export type ChangeRule = z.infer<typeof ChangeRuleSchema>;
