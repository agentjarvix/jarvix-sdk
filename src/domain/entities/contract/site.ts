import { z } from "zod";
import { ExternalIdSchema, UnknownValueSchema, UtcInstantSchema } from "./values.ts";

/** Who may ask for something that takes the site: only the tenant's team, or its customers too. */
export const SiteUsersSchema = z.enum(["TEAM", "EVERYONE"]);
export type SiteUsers = z.infer<typeof SiteUsersSchema>;

export const SiteSignInResultSchema = z.enum([
  "OK",
  /** It was tried once, and no agent signs in again until the sign-in is replaced. */
  "WRONG_CREDENTIALS",
  "DID_NOT_OPEN",
  /** The site asked for a code that the Runtime cannot make. */
  "ASKED_FOR_CODE",
]);
export type SiteSignInResult = z.infer<typeof SiteSignInResultSchema>;

/** How the agents sign in. The Runtime keeps it closed, and never gives it back. */
export const SiteSignInSchema = z.strictObject({
  user: z.string().min(1).max(500),
  password: z.string().min(1).max(500),
  /** Of an authenticator app, when the site asks for its code. */
  authenticatorKey: z.string().min(1).max(500).optional(),
});
export type SiteSignIn = z.infer<typeof SiteSignInSchema>;

const siteReference = { externalTenantId: ExternalIdSchema, siteId: z.uuid() };

/** With https. One that is not an address, or not a public one, is refused by its own code. */
const SiteAddressSchema = z.string().max(2_000);

/** What the owner wants from the site, in their own words. The agents read it each time that they use the site. */
const SiteGuidanceSchema = z.string().trim().max(4_000);

/** The agents that use it, by their external ids. Null is all of them, also those created later. Empty is none of them. */
const SiteAgentsSchema = z.array(ExternalIdSchema)
  .refine((ids) => new Set(ids).size === ids.length, "An agent is listed once.").nullable();

/** Registers a site for the tenant's agents to learn from and to use. Its first visit begins by itself. */
export const AddSiteSchema = z.strictObject({
  externalTenantId: ExternalIdSchema,
  address: SiteAddressSchema,
  guidance: SiteGuidanceSchema,
  usedBy: SiteUsersSchema,
  externalAgentIds: SiteAgentsSchema.default(null),
  signIn: SiteSignInSchema.optional(),
});
export type AddSite = z.infer<typeof AddSiteSchema>;

/**
 * Changes what is here, and nothing else. With a new address and no sign-in, the site is left with none: the one that
 * was kept is never sent to another address.
 */
export const ChangeSiteSchema = z.strictObject({
  ...siteReference,
  address: SiteAddressSchema.optional(),
  guidance: SiteGuidanceSchema.optional(),
  usedBy: SiteUsersSchema.optional(),
  externalAgentIds: SiteAgentsSchema.optional(),
  signIn: SiteSignInSchema.optional(),
}).refine((change) => Object.keys(change).length > 2, "A change says what changes.");
export type ChangeSite = z.infer<typeof ChangeSiteSchema>;

/**
 * Says whether one agent uses the site, and changes nothing for the others. An agent that does not neither goes there nor
 * answers with what was learned there, and nothing is erased.
 */
export const TurnSiteSchema = z.strictObject({
  ...siteReference,
  externalAgentId: ExternalIdSchema,
  isOn: z.boolean(),
});
export type TurnSite = z.infer<typeof TurnSiteSchema>;

/** Puts a sign-in in the place of the one that is kept. */
export const ReplaceSiteSignInSchema = z.strictObject({ ...siteReference, ...SiteSignInSchema.shape });
export type ReplaceSiteSignIn = z.infer<typeof ReplaceSiteSignInSchema>;

const turnedSiteFields = {
  /** The sends that will not be made any more, because no agent uses the site now. */
  canceledSends: z.int().nonnegative(),
};

export const TurnedSiteSchema = z.strictObject(turnedSiteFields);
export type TurnedSite = z.infer<typeof TurnedSiteSchema>;

export const ReceivedTurnedSiteSchema = z.object(turnedSiteFields);
export type ReceivedTurnedSite = z.infer<typeof ReceivedTurnedSiteSchema>;

const freeActionFields = {
  actionId: z.uuid(),
  name: z.string(),
  /** The title of the page that it is in. */
  page: z.string(),
  /** Who allowed it, by the id that the platform gave them. */
  allowedBy: z.string(),
  allowedAt: UtcInstantSchema,
};

/** What the agents send in the site without an OK. It only comes from the OK of someone, for that same form. */
export const SiteFreeActionSchema = z.strictObject(freeActionFields);
export type SiteFreeAction = z.infer<typeof SiteFreeActionSchema>;

const siteAgentFields = { externalAgentId: z.string(), uses: z.boolean() };

/** Whether an agent uses the site while nobody said it of that one: yes with ALL, and no with LISTED. */
export const SiteAgentScopeSchema = z.enum(["ALL", "LISTED"]);
export type SiteAgentScope = z.infer<typeof SiteAgentScopeSchema>;

const siteFields = {
  siteId: z.uuid(),
  address: z.string(),
  guidance: z.string(),
  hasSignIn: z.boolean(),
  /** Null until somebody signs in with the sign-in of now. */
  signInCheckedAt: UtcInstantSchema.nullable(),
  /** Whether a test that was asked for is still to end. */
  isTestingSignIn: z.boolean(),
  /** How many pages, read behind the sign-in, no agent uses before someone confirms them. */
  waitingPages: z.int().nonnegative(),
  /** What the agent looked for in the site and got no answer to, and when it stopped looking; both null without it. */
  lookedFor: z.string().nullable(),
  gaveUpAt: UtcInstantSchema.nullable(),
};

export const SiteSchema = z.strictObject({
  ...siteFields,
  usedBy: SiteUsersSchema,
  agentScope: SiteAgentScopeSchema,
  /** Each agent of the tenant, and whether it uses the site now. */
  agents: z.array(z.strictObject(siteAgentFields)),
  signInResult: SiteSignInResultSchema.nullable(),
  freeActions: z.array(SiteFreeActionSchema),
});
export type Site = z.infer<typeof SiteSchema>;

export const ReceivedSiteSchema = z.object({
  ...siteFields,
  usedBy: SiteUsersSchema.or(UnknownValueSchema),
  agentScope: SiteAgentScopeSchema.or(UnknownValueSchema),
  agents: z.array(z.object(siteAgentFields)),
  signInResult: SiteSignInResultSchema.or(UnknownValueSchema).nullable(),
  freeActions: z.array(z.object(freeActionFields)),
});
export type ReceivedSite = z.infer<typeof ReceivedSiteSchema>;

/** The oldest first. */
export const SiteListSchema = z.strictObject({ sites: z.array(SiteSchema) });
export type SiteList = z.infer<typeof SiteListSchema>;

export const ReceivedSiteListSchema = z.object({ sites: z.array(ReceivedSiteSchema) });
export type ReceivedSiteList = z.infer<typeof ReceivedSiteListSchema>;

const waitingPageFields = {
  /** Of this text. The page has another one when it is read again. */
  versionId: z.uuid(),
  title: z.string(),
  address: z.string(),
  text: z.string(),
  readAt: UtcInstantSchema,
  /** What the agents use meanwhile. Null for a page that is new. */
  confirmedText: z.string().nullable(),
};

/** What was read behind the sign-in, which no agent uses before someone confirms it. */
export const SiteWaitingPagesSchema = z.strictObject({ pages: z.array(z.strictObject(waitingPageFields)) });
export type SiteWaitingPages = z.infer<typeof SiteWaitingPagesSchema>;

export const ReceivedSiteWaitingPagesSchema = z.object({ pages: z.array(z.object(waitingPageFields)) });
export type ReceivedSiteWaitingPages = z.infer<typeof ReceivedSiteWaitingPagesSchema>;

/** Confirms or refuses exactly the texts that the person saw. */
export const DecideSitePagesSchema = z.strictObject({
  ...siteReference,
  versionIds: z.array(z.uuid()).min(1).max(500)
    .refine((ids) => new Set(ids).size === ids.length, "A page is listed once."),
  /** The person, by the id that the platform gave them. */
  decidedBy: ExternalIdSchema,
});
export type DecideSitePages = z.infer<typeof DecideSitePagesSchema>;

/** SUPERSEDED was read again since, or decided the other way, and nothing changed. */
export const DecidedSitePageResultSchema = z.enum(["DONE", "SUPERSEDED"]);
export type DecidedSitePageResult = z.infer<typeof DecidedSitePageResultSchema>;

/** In the order that they were sent. */
export const DecidedSitePagesSchema = z.strictObject({
  pages: z.array(z.strictObject({ versionId: z.uuid(), result: DecidedSitePageResultSchema })),
});
export type DecidedSitePages = z.infer<typeof DecidedSitePagesSchema>;

export const ReceivedDecidedSitePagesSchema = z.object({
  pages: z.array(z.object({
    versionId: z.uuid(),
    result: DecidedSitePageResultSchema.or(UnknownValueSchema),
  })),
});
export type ReceivedDecidedSitePages = z.infer<typeof ReceivedDecidedSitePagesSchema>;

export const SiteApprovalStateSchema = z.enum([
  "PENDING",
  /** It had the OK and nobody knows whether the site took it. Someone looks there and says so. */
  "MAYBE_SENT",
]);
export type SiteApprovalState = z.infer<typeof SiteApprovalStateSchema>;

const siteApprovalFields = {
  approvalId: z.uuidv7(),
  siteId: z.uuid(),
  /** Of the site. */
  address: z.string(),
  /** The button that would be pressed. */
  action: z.string(),
  /** The title of the page of the form. */
  page: z.string(),
  pageAddress: z.string(),
  title: z.string(),
  explanation: z.string(),
  /** Whether it asks again because the form changed since the OK before it. */
  pageChanged: z.boolean(),
  /** The conversation in which somebody asked for it; null when it is of the site's own work. */
  conversationId: z.uuid().nullable(),
  /** Whether this same form already went without an OK when it was asked, and asks because of what it says of who asked. */
  wasAlwaysAllowed: z.boolean(),
  /** Whether `allowAlways` would change anything: this form can go without an OK, and does not yet. */
  mayAllowAlways: z.boolean(),
  askedAt: UtcInstantSchema,
};
const siteApprovalValue = {
  name: z.string(),
  value: z.string(),
  /** Whether it says something of the person who asked. */
  containsAskerData: z.boolean(),
};

/** With CHECK and RADIO the value is `true` or `false`, and with the others it is the text that a person reads. */
export const SiteFieldKindSchema = z.enum(["TEXT", "CHOICE", "CHECK", "RADIO"]);
export type SiteFieldKind = z.infer<typeof SiteFieldKindSchema>;

/** Something that an agent will send in a site only with the OK of someone, exactly as it is here. */
export const SiteApprovalSchema = z.strictObject({
  ...siteApprovalFields,
  fields: z.array(z.strictObject({ ...siteApprovalValue, kind: SiteFieldKindSchema })),
  state: SiteApprovalStateSchema,
});
export type SiteApproval = z.infer<typeof SiteApprovalSchema>;

/** Those that wait for someone, the oldest first. */
export const SiteApprovalListSchema = z.strictObject({ approvals: z.array(SiteApprovalSchema) });
export type SiteApprovalList = z.infer<typeof SiteApprovalListSchema>;

export const ReceivedSiteApprovalListSchema = z.object({
  approvals: z.array(z.object({
    ...siteApprovalFields,
    fields: z.array(z.object({ ...siteApprovalValue, kind: SiteFieldKindSchema.or(UnknownValueSchema) })),
    state: SiteApprovalStateSchema.or(UnknownValueSchema),
  })),
});
export type ReceivedSiteApprovalList = z.infer<typeof ReceivedSiteApprovalListSchema>;

const siteApprovalReference = { ...siteReference, approvalId: z.uuidv7() };

/** Gives the OK or refuses. The send comes after the answer to this call. */
export const DecideSiteApprovalSchema = z.strictObject({
  ...siteApprovalReference,
  decision: z.enum(["APPROVED", "REJECTED"]),
  /** Whether the agents send this same form without an OK from now on. It counts only with APPROVED. */
  allowAlways: z.boolean(),
  decidedBy: ExternalIdSchema,
});
export type DecideSiteApproval = z.infer<typeof DecideSiteApprovalSchema>;

/** Says whether what is MAYBE_SENT is in the site. When it is not, the same OK is asked for again. */
export const AnswerSiteArrivalSchema = z.strictObject({
  ...siteApprovalReference,
  arrived: z.boolean(),
  decidedBy: ExternalIdSchema,
});
export type AnswerSiteArrival = z.infer<typeof AnswerSiteArrivalSchema>;
