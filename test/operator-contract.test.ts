import { describe, expect, it } from "vitest";
import {
  ListedAgentSchema,
  NamedPlatformSchema,
  OperatorChangeAgentSchema,
  OperatorChangeTenantSchema,
  PlatformListSchema,
  ReceivedListedAgentSchema,
  ReceivedNamedPlatformSchema,
  ReceivedPlatformListSchema,
  ReceivedStoppedNumberPageSchema,
  StoppedNumberPageSchema,
} from "../src/domain/entities/contract/index.ts";

const acme = { key: "acme-runtime", name: "Acme" };
const bakery = { externalTenantId: "bakery" };
const reception = { ...bakery, externalAgentId: "reception" };

describe("what an operator sends and reads", () =>
{
  it("names every platform by its key", () =>
  {
    expect(NamedPlatformSchema.parse(acme)).toEqual(acme);
    expect(ReceivedNamedPlatformSchema.parse({ ...acme, addedLater: 1 })).toEqual(acme);
    expect(PlatformListSchema.parse({ platforms: [acme] })).toEqual({ platforms: [acme] });
    expect(ReceivedPlatformListSchema.parse({ platforms: [{ ...acme, addedLater: 1 }], addedLater: 1 }))
      .toEqual({ platforms: [acme] });
  });

  it("changes the name and the maximum of a tenant, and never its owners", () =>
  {
    for (
      const [change, accepted] of [
        [{ name: "Bakery" }, true],
        [{ spendingLimitUsd: 5 }, true],
        [{ spendingLimitUsd: 5, spendingLimitPeriod: "MONTH" }, true],
        [{ spendingLimitUsd: 5, spendingLimitPeriod: "WEEK" }, false],
        [{ spendingLimitUsd: null }, true],
        [{}, false],
        [{ owners: [] }, false],
        [{ name: "Bakery", owners: null }, false],
      ] as const
    )
    {
      expect(OperatorChangeTenantSchema.safeParse({ ...bakery, ...change }).success).toBe(accepted);
    }
  });

  it("turns an agent on and off, and changes nothing else in it", () =>
  {
    for (
      const [change, accepted] of [
        [{ status: "ACTIVE" }, true],
        [{ status: "INACTIVE" }, true],
        [{ status: "SETUP" }, false],
        [{}, false],
        [{ status: "ACTIVE", name: "Reception" }, false],
        [{ status: "ACTIVE", leaveSetup: true }, false],
      ] as const
    )
    {
      expect(OperatorChangeAgentSchema.safeParse({ ...reception, ...change }).success).toBe(accepted);
    }
  });

  it("reads of an agent only what a list says", () =>
  {
    const listed = { externalAgentId: "reception", name: "Reception", status: "INACTIVE" };
    expect(ListedAgentSchema.parse(listed)).toEqual(listed);
    expect(ListedAgentSchema.safeParse({ ...listed, answeredPeople: [] }).success).toBe(false);
    expect(ReceivedListedAgentSchema.parse({ ...listed, status: "ADDED_LATER", addedLater: 1 }))
      .toEqual({ ...listed, status: "UNKNOWN" });
  });

  it("reads the numbers that stopped, without the phone", () =>
  {
    const stopped = {
      ...reception,
      tenantName: "Bakery",
      agentName: "Reception",
      state: "UNLINKED",
      since: "2027-01-01T12:00:00Z",
    };
    const page = { numbers: [stopped, { ...stopped, since: null }], next: "next-page" };
    expect(StoppedNumberPageSchema.parse(page)).toEqual(page);
    expect(
      StoppedNumberPageSchema.safeParse({ numbers: [{ ...stopped, number: "+5520080000001" }], next: null })
        .success,
    ).toBe(false);
    expect(ReceivedStoppedNumberPageSchema.parse({
      numbers: [{ ...stopped, state: "ADDED_LATER", addedLater: 1 }],
      next: null,
    })).toEqual({ numbers: [{ ...stopped, state: "UNKNOWN" }], next: null });
  });
});
