import { createLocalJWKSet, type JSONWebKeySet, type JWTVerifyGetKey } from "jose";
import { AccessKeysUnavailable } from "../../domain/exceptions/access/access-keys-unavailable.ts";

export interface LastGoodKeysOptions
{
  /** Age in milliseconds after which the keys are read again. */
  readonly maxAge?: number;
  /** Shortest time in milliseconds between two reads while there are keys to use. */
  readonly cooldown?: number;
  /** Time limit in milliseconds of one read. */
  readonly timeout?: number;
}

interface KeySet
{
  readonly key: JWTVerifyGetKey;
  readonly keyIds: ReadonlySet<string | undefined>;
  readonly readAt: number;
}

const defaultMaxAge = 24 * 60 * 60 * 1000;
const defaultCooldown = 30 * 1000;
const defaultTimeout = 3 * 1000;

function isJsonWebKeySet(value: unknown): value is JSONWebKeySet
{
  return typeof value === "object" && value !== null && "keys" in value && Array.isArray(value.keys);
}

async function readKeySet(jwksUri: string, timeout: number): Promise<KeySet>
{
  const response = await fetch(jwksUri, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(`The key address answered ${response.status.toString()}`);
  const body: unknown = await response.json();
  if (!isJsonWebKeySet(body)) throw new Error("The key address did not answer with a JSON Web Key Set");
  return {
    key: createLocalJWKSet(body),
    keyIds: new Set(body.keys.map((key) => key.kid)),
    readAt: Date.now(),
  };
}

/**
 * The provider's keys, kept while the provider is down. jose's remote set refuses every access once its cache expires
 * and a read fails. This one reads again when the keys are old or an access names an unknown key, and keeps the last
 * good keys when that read fails.
 */
export function lastGoodKeys(jwksUri: string, options: LastGoodKeysOptions = {}): JWTVerifyGetKey
{
  const { maxAge = defaultMaxAge, cooldown = defaultCooldown, timeout = defaultTimeout } = options;
  let lastGood: KeySet | undefined;
  let lastAttemptAt = 0;
  let pendingRead: Promise<KeySet> | undefined;

  /** Accesses that arrive during a read wait for that same read. */
  function read(): Promise<KeySet>
  {
    if (pendingRead !== undefined) return pendingRead;
    lastAttemptAt = Date.now();
    pendingRead = readKeySet(jwksUri, timeout)
      .then((keySet) => lastGood = keySet)
      .finally(() => pendingRead = undefined);
    return pendingRead;
  }

  async function currentKeys(keyId: string | undefined): Promise<KeySet>
  {
    const known = lastGood;
    if (known === undefined)
    {
      try
      {
        return await read();
      }
      catch (error)
      {
        throw new AccessKeysUnavailable(error);
      }
    }
    const now = Date.now();
    const needsRead = now - known.readAt > maxAge || !known.keyIds.has(keyId);
    if (!needsRead || (pendingRead === undefined && now - lastAttemptAt < cooldown)) return known;
    try
    {
      return await read();
    }
    catch
    {
      return known;
    }
  }

  return async (header, token) => (await currentKeys(header.kid)).key(header, token);
}
