import { describe, expect, it } from "vitest";
import {
  AddSiteSchema,
  AnswerSiteArrivalSchema,
  ChangeSiteSchema,
  DecidedSitePagesSchema,
  DecideSiteApprovalSchema,
  DecideSitePagesSchema,
  ReceivedDecidedSitePagesSchema,
  ReceivedSiteApprovalListSchema,
  ReceivedSiteListSchema,
  ReplaceSiteSignInSchema,
  SiteApprovalListSchema,
  SiteListSchema,
  SiteWaitingPagesSchema,
  TurnedSiteSchema,
  TurnSiteSchema,
} from "../src/domain/entities/contract/index.ts";

const siteId = "0199a000-0000-7000-8000-000000000001";
const approvalId = "0199a000-0000-7000-8000-000000000002";
const versionId = "0199a000-0000-7000-8000-000000000003";
const at = "2026-12-31T12:00:00.000Z";
const reference = { externalTenantId: "acme", siteId };
const signIn = { user: "ana", password: " synthetic " };
const add = {
  externalTenantId: "acme",
  address: "https://acme.example/support",
  guidance: "Aprenda como abrir um chamado.",
  usedBy: "TEAM",
};
const site = {
  siteId,
  address: add.address,
  guidance: add.guidance,
  usedBy: "EVERYONE",
  agentScope: "ALL",
  agents: [{ externalAgentId: "reception", uses: true }, { externalAgentId: "sales", uses: false }],
  hasSignIn: true,
  signInResult: "OK",
  signInCheckedAt: at,
  isTestingSignIn: false,
  waitingPages: 2,
  lookedFor: "Um retorno sobre o chamado",
  gaveUpAt: at,
  freeActions: [
    { actionId: versionId, name: "Responder", page: "Chamado", allowedBy: "user-1", allowedAt: at },
  ],
};
const approval = {
  approvalId,
  siteId,
  address: add.address,
  action: "Enviar",
  page: "Novo chamado",
  pageAddress: "https://acme.example/support/new",
  fields: [
    { name: "Assunto", value: "Nota fiscal", kind: "TEXT", containsAskerData: true },
    { name: "Urgente", value: "true", kind: "CHECK", containsAskerData: false },
  ],
  title: "Posso abrir este chamado?",
  explanation: "A Ana pediu a segunda via.",
  pageChanged: false,
  conversationId: null,
  wasAlwaysAllowed: false,
  mayAllowAlways: true,
  state: "PENDING",
  askedAt: at,
};

describe("the sites that a tenant's agents learn from and use", () =>
{
  it("registers a site with or without a sign-in, whose password stays as it was typed", () =>
  {
    expect(AddSiteSchema.parse(add)).toEqual({ ...add, externalAgentIds: null });
    const whole = { ...add, externalAgentIds: ["reception"], signIn: { ...signIn, authenticatorKey: "KEY" } };
    expect(AddSiteSchema.parse(whole)).toEqual(whole);
    expect(AddSiteSchema.parse({ ...add, guidance: "" }).guidance).toBe("");
    expect(AddSiteSchema.parse({ ...add, externalAgentIds: [] }).externalAgentIds).toEqual([]);
    for (
      const wrong of [
        { externalAgentIds: ["reception", "reception"] },
        { guidance: "x".repeat(4_001) },
        { usedBy: "NOBODY" },
        { signIn: { user: "ana" } },
        { signIn: { ...signIn, code: "123" } },
      ]
    )
    {
      expect(AddSiteSchema.safeParse({ ...add, ...wrong }).success, Object.keys(wrong).join()).toBe(false);
    }
  });

  it("takes an address that is wrong, because it is refused by a code of its own", () =>
  {
    expect(AddSiteSchema.safeParse({ ...add, address: "acme" }).success).toBe(true);
  });

  it("changes any field alone, and refuses a change of nothing", () =>
  {
    for (
      const change of [
        { guidance: "" },
        { usedBy: "EVERYONE" },
        { externalAgentIds: null },
        { externalAgentIds: [] },
        { signIn },
      ]
    )
    {
      expect(ChangeSiteSchema.parse({ ...reference, ...change })).toEqual({ ...reference, ...change });
    }
    expect(ChangeSiteSchema.safeParse(reference).success).toBe(false);
    const turn = { ...reference, externalAgentId: "reception", isOn: false };
    expect(TurnSiteSchema.parse(turn)).toEqual(turn);
    // It is always of one agent, and never of the site as a whole.
    expect(TurnSiteSchema.safeParse({ ...reference, isOn: false }).success).toBe(false);
    expect(ReplaceSiteSignInSchema.parse({ ...reference, ...signIn })).toEqual({ ...reference, ...signIn });
  });

  it("never gives back a sign-in, and the app accepts what is newer", () =>
  {
    expect(SiteListSchema.parse({ sites: [site] })).toEqual({ sites: [site] });
    expect(SiteListSchema.safeParse({ sites: [{ ...site, signIn }] }).success).toBe(false);
    const newer = {
      sites: [{ ...site, usedBy: "LATER", agentScope: "LATER", signInResult: "LATER", later: true }],
      later: true,
    };
    expect(ReceivedSiteListSchema.parse(newer)).toEqual({
      sites: [{ ...site, usedBy: "UNKNOWN", agentScope: "UNKNOWN", signInResult: "UNKNOWN" }],
    });
    const untried = { ...site, signInResult: null, signInCheckedAt: null };
    expect(ReceivedSiteListSchema.parse({ sites: [untried] })).toEqual({ sites: [untried] });
    expect(TurnedSiteSchema.parse({ canceledSends: 0 })).toEqual({ canceledSends: 0 });
  });

  it("decides the texts of the pages that the person saw", () =>
  {
    const page = { versionId, title: "Regras", address: add.address, text: "Texto", readAt: at };
    const pages = [{ ...page, confirmedText: null }, { ...page, confirmedText: "Antes" }];
    expect(SiteWaitingPagesSchema.parse({ pages })).toEqual({ pages });
    const decide = { ...reference, versionIds: [versionId], decidedBy: "user-1" };
    expect(DecideSitePagesSchema.parse(decide)).toEqual(decide);
    for (const versionIds of [[], [versionId, versionId], ["1"]])
    {
      expect(DecideSitePagesSchema.safeParse({ ...decide, versionIds }).success).toBe(false);
    }
    const decided = { pages: [{ versionId, result: "SUPERSEDED" }] };
    expect(DecidedSitePagesSchema.parse(decided)).toEqual(decided);
    expect(ReceivedDecidedSitePagesSchema.parse({ pages: [{ versionId, result: "LATER" }] })).toEqual({
      pages: [{ versionId, result: "UNKNOWN" }],
    });
  });

  it("asks for the OK of exactly what will be sent, and whether what may have been sent arrived", () =>
  {
    const approvals = [approval, { ...approval, conversationId: siteId, state: "MAYBE_SENT" }];
    expect(SiteApprovalListSchema.parse({ approvals })).toEqual({ approvals });
    const field = { name: "Cor", value: "Azul", containsAskerData: false };
    expect(
      ReceivedSiteApprovalListSchema.parse({
        approvals: [{ ...approval, state: "LATER", fields: [{ ...field, kind: "LATER" }] }],
      }),
    ).toEqual({ approvals: [{ ...approval, state: "UNKNOWN", fields: [{ ...field, kind: "UNKNOWN" }] }] });
    const decide = {
      ...reference,
      approvalId,
      decision: "APPROVED",
      allowAlways: true,
      decidedBy: "user-1",
    };
    expect(DecideSiteApprovalSchema.parse(decide)).toEqual(decide);
    expect(DecideSiteApprovalSchema.safeParse({ ...decide, decision: "LATER" }).success).toBe(false);
    const arrival = { ...reference, approvalId, arrived: false, decidedBy: "user-1" };
    expect(AnswerSiteArrivalSchema.parse(arrival)).toEqual(arrival);
  });
});
