import { exportJWK, generateKeyPair, type JWK, type JWTPayload, SignJWT } from "jose";
import { createServer } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AccessConfiguration,
  AccessKeysUnavailable,
  type AccessRefusalReason,
  AccessRefused,
  createAccessVerifier,
} from "../src/infrastructure/access/index.ts";

const issuer = "https://issuer.test";
const audience = "https://runtime.test";
const claims: JWTPayload = { iss: issuer, aud: audience, client_id: "app-hospital" };
const minute = 60 * 1000;
const day = 24 * 60 * minute;

interface SigningKey
{
  readonly privateKey: CryptoKey;
  readonly publicJwk: JWK;
}

async function signingKey(keyId: string): Promise<SigningKey>
{
  const { privateKey, publicKey } = await generateKeyPair("ES256", { extractable: true });
  return { privateKey, publicJwk: { ...await exportJWK(publicKey), kid: keyId, alg: "ES256", use: "sig" } };
}

const firstKey = await signingKey("first");
const secondKey = await signingKey("second");

/** Signs exactly these claims with `key` under the key id `keyId`. */
async function sign(payload: JWTPayload, key = firstKey, keyId = key.publicJwk.kid): Promise<string>
{
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "ES256", ...(keyId === undefined ? {} : { kid: keyId }) })
    .sign(key.privateKey);
}

/** An access valid for ten minutes from now, unless the claims say otherwise. */
async function signAccess(payload: JWTPayload, key = firstKey, keyId = key.publicJwk.kid): Promise<string>
{
  return await sign({ exp: Math.floor(Date.now() / 1000) + 600, ...payload }, key, keyId);
}

/** The key address of a provider that the test can rotate or stop. */
let publishedKeys: readonly JWK[] = [];
let providerIsUp = true;
let reads = 0;
const provider = createServer((_request, response) =>
{
  reads += 1;
  response.writeHead(providerIsUp ? 200 : 503, { "content-type": "application/json" });
  response.end(providerIsUp ? JSON.stringify({ keys: publishedKeys }) : "");
});

let configuration: AccessConfiguration;

beforeEach(async () =>
{
  vi.useFakeTimers({ toFake: ["Date"] });
  publishedKeys = [firstKey.publicJwk];
  providerIsUp = true;
  reads = 0;
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (address === null || typeof address === "string") throw new Error("The test provider has no port");
  configuration = { issuer, audience, jwksUri: `http://127.0.0.1:${address.port.toString()}/jwks` };
});

afterEach(async () =>
{
  vi.useRealTimers();
  provider.closeAllConnections();
  await new Promise((resolve) => provider.close(resolve));
});

function advance(milliseconds: number): void
{
  vi.setSystemTime(Date.now() + milliseconds);
}

async function expectRefused(result: Promise<string>, reason: AccessRefusalReason): Promise<void>
{
  const error: unknown = await result.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AccessRefused);
  expect(error).toMatchObject({ reason });
}

describe("the check of an access", () =>
{
  it("returns the application named by the access", async () =>
  {
    expect(await createAccessVerifier(configuration)(await signAccess(claims))).toBe("app-hospital");
  });

  it("reads the application from the configured claim", async () =>
  {
    const verify = createAccessVerifier({ ...configuration, applicationClaim: "azp" });
    expect(await verify(await signAccess({ ...claims, azp: "app-gym" }))).toBe("app-gym");
  });

  it.each<[AccessRefusalReason, JWTPayload]>([
    ["issuer", { ...claims, iss: "https://other.test" }],
    ["audience", { ...claims, aud: "https://cities.test" }],
    ["expired", { ...claims, exp: 1 }],
    ["not_yet_valid", { ...claims, nbf: 99_999_999_999 }],
    ["missing_application", { iss: issuer, aud: audience }],
    ["missing_application", { ...claims, client_id: "" }],
  ])("refuses with the reason %s the claims %j", async (reason, payload) =>
  {
    await expectRefused(createAccessVerifier(configuration)(await signAccess(payload)), reason);
  });

  it("refuses an access that never expires", async () =>
  {
    await expectRefused(createAccessVerifier(configuration)(await sign(claims)), "missing_expiry");
  });

  it("refuses an access signed by another key under a known key id", async () =>
  {
    await expectRefused(
      createAccessVerifier(configuration)(await signAccess(claims, secondKey, "first")),
      "signature",
    );
  });

  it("refuses an access whose claims were changed after it was signed", async () =>
  {
    const [header, , signature] = (await signAccess(claims)).split(".");
    const [, changed] = (await signAccess({ ...claims, client_id: "app-gym" })).split(".");
    await expectRefused(
      createAccessVerifier(configuration)([header, changed, signature].join(".")),
      "signature",
    );
  });

  it("refuses an access without a signature algorithm", async () =>
  {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const unsigned = `${encode({ alg: "none" })}.${encode({ ...claims, exp: 99_999_999_999 })}.`;
    await expectRefused(createAccessVerifier(configuration)(unsigned), "signature");
  });

  it.each(["", "not an access", "a.b.c"])("refuses the malformed access %j", async (access) =>
  {
    await expectRefused(createAccessVerifier(configuration)(access), "malformed");
  });

  it("never puts the access or its claims in the refusal", async () =>
  {
    const access = await signAccess({ ...claims, exp: 1 });
    const error: unknown = await createAccessVerifier(configuration)(access).catch((caught: unknown) =>
      caught
    );
    expect(error).toStrictEqual(new AccessRefused("expired"));
    expect(error).not.toHaveProperty("cause");
  });
});

describe("the provider's keys", () =>
{
  it("are read once for simultaneous and later accesses", async () =>
  {
    const verify = createAccessVerifier(configuration);
    const access = await signAccess(claims);
    await Promise.all([verify(access), verify(access), verify(access)]);
    await verify(access);
    expect(reads).toBe(1);
  });

  it("stay in use when they are old and the provider is down", async () =>
  {
    const verify = createAccessVerifier(configuration);
    await verify(await signAccess(claims));
    providerIsUp = false;
    advance(day + minute);
    expect(await verify(await signAccess(claims))).toBe("app-hospital");
    expect(reads).toBe(2);
  });

  it("are read again after a day", async () =>
  {
    const verify = createAccessVerifier(configuration);
    await verify(await signAccess(claims));
    publishedKeys = [secondKey.publicJwk];
    advance(day + minute);
    await expectRefused(verify(await signAccess(claims)), "signature");
    expect(await verify(await signAccess(claims, secondKey))).toBe("app-hospital");
    expect(reads).toBe(2);
  });

  it("are read again for an unknown key id, which accepts a rotated key at once", async () =>
  {
    const verify = createAccessVerifier(configuration);
    await verify(await signAccess(claims));
    publishedKeys = [firstKey.publicJwk, secondKey.publicJwk];
    advance(minute);
    const rotated = await signAccess(claims, secondKey);
    expect(await Promise.all([verify(rotated), verify(rotated)])).toEqual(["app-hospital", "app-hospital"]);
    expect(reads).toBe(2);
  });

  it("are read at most once per cooldown for unknown key ids, with the provider up or down", async () =>
  {
    const verify = createAccessVerifier(configuration);
    await verify(await signAccess(claims));
    const unknown = await signAccess(claims, secondKey);
    await expectRefused(verify(unknown), "signature");
    expect(reads).toBe(1);
    advance(minute);
    await expectRefused(verify(unknown), "signature");
    await expectRefused(verify(unknown), "signature");
    expect(reads).toBe(2);
    providerIsUp = false;
    advance(minute);
    await expectRefused(verify(await signAccess(claims, secondKey)), "signature");
    await expectRefused(verify(await signAccess(claims, secondKey)), "signature");
    expect(reads).toBe(3);
  });

  it("are unavailable, which refuses nothing, until the provider answers for the first time", async () =>
  {
    providerIsUp = false;
    const verify = createAccessVerifier(configuration);
    const access = await signAccess(claims);
    await expect(verify(access)).rejects.toBeInstanceOf(AccessKeysUnavailable);
    providerIsUp = true;
    expect(await verify(access)).toBe("app-hospital");
  });
});
