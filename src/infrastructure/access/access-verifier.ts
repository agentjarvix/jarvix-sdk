import { errors, jwtVerify } from "jose";
import { type AccessRefusalReason, AccessRefused } from "../../domain/exceptions/access/access-refused.ts";
import { lastGoodKeys } from "./last-good-keys.ts";

/** All that is known about the provider, so another provider is only another configuration. */
export interface AccessConfiguration
{
  readonly issuer: string;
  /** This service, as the provider names it in the accesses issued for it. */
  readonly audience: string;
  readonly jwksUri: string;
  /** The claim that names the application; `client_id` when absent. */
  readonly applicationClaim?: string;
}

/** Returns the application's id, or throws `AccessRefused` or `AccessKeysUnavailable`. */
export type AccessVerifier = (access: string) => Promise<string>;

const defaultApplicationClaim = "client_id";
const signatureAlgorithms = ["RS256", "ES256", "PS256"];
const clockToleranceSeconds = 5;

const claimReasons: ReadonlyMap<string, AccessRefusalReason> = new Map([
  ["iss", "issuer"],
  ["aud", "audience"],
  ["nbf", "not_yet_valid"],
  ["exp", "missing_expiry"],
]);

function refusalReason(error: errors.JOSEError): AccessRefusalReason
{
  if (error instanceof errors.JWTExpired) return "expired";
  if (error instanceof errors.JWTClaimValidationFailed) return claimReasons.get(error.claim) ?? "malformed";
  if (error instanceof errors.JWSInvalid || error instanceof errors.JWTInvalid) return "malformed";
  return "signature";
}

/** The check a service makes on each access. It issues nothing. */
export function createAccessVerifier(configuration: AccessConfiguration): AccessVerifier
{
  const { issuer, audience, jwksUri, applicationClaim = defaultApplicationClaim } = configuration;
  const keys = lastGoodKeys(jwksUri);
  return async (access) =>
  {
    try
    {
      const { payload } = await jwtVerify(access, keys, {
        issuer,
        audience,
        algorithms: signatureAlgorithms,
        clockTolerance: clockToleranceSeconds,
        // jose checks the expiry only when the access has one.
        requiredClaims: ["exp"],
      });
      const application = payload[applicationClaim];
      if (typeof application !== "string" || application === "")
      {
        throw new AccessRefused("missing_application");
      }
      return application;
    }
    catch (error)
    {
      if (error instanceof errors.JOSEError) throw new AccessRefused(refusalReason(error));
      throw error;
    }
  };
}
