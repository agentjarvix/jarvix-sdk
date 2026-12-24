export type AccessRefusalReason =
  | "malformed"
  | "signature"
  | "issuer"
  | "audience"
  | "expired"
  | "not_yet_valid"
  | "missing_expiry"
  | "missing_application";

/** The access is not valid for this service. It carries only the reason, never the access or its claims. */
export class AccessRefused extends Error
{
  override readonly name = "AccessRefused";

  constructor(readonly reason: AccessRefusalReason)
  {
    super(`Access refused: ${reason}`);
  }
}
