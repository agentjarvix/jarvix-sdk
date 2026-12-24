import { Webhook, WebhookVerificationError } from "standardwebhooks";
import { webhookHeaders } from "../../domain/entities/webhook/event-envelope.ts";
import { WebhookRefused } from "../../domain/exceptions/webhook/webhook-refused.ts";
import { WebhookSecretInvalid } from "../../domain/exceptions/webhook/webhook-secret-invalid.ts";

const secretPattern = /^(?:whsec_)?((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/u;
/** The sizes that Standard Webhooks accepts. */
const minimumSecretBytes = 24;
const maximumSecretBytes = 64;

export interface WebhookToSign
{
  /** The event's id, the same in every attempt. */
  readonly id: string;
  /** Exactly the text that is sent. */
  readonly body: string;
  /** The receiver's secret; two while it is being changed. */
  readonly secrets: readonly string[];
  /** The instant of this attempt. */
  readonly sentAt: Date;
}

export interface WebhookToVerify
{
  readonly headers: Readonly<Record<string, string>>;
  /** Exactly the text that arrived, before any JSON parsing. */
  readonly body: string;
  readonly secret: string;
}

function checkedSecret(secret: string): string
{
  const encoded = secretPattern.exec(secret)?.[1];
  if (encoded === undefined) throw new WebhookSecretInvalid("it is not base64, with or without whsec_");
  const bytes = Buffer.from(encoded, "base64").length;
  if (bytes < minimumSecretBytes || bytes > maximumSecretBytes)
  {
    throw new WebhookSecretInvalid(
      `it has ${String(bytes)} bytes, and needs ${String(minimumSecretBytes)} to ${
        String(maximumSecretBytes)
      }`,
    );
  }
  return secret;
}

function checkedSecrets(secrets: readonly string[]): readonly string[]
{
  if (secrets.length < 1 || secrets.length > 2)
  {
    throw new WebhookSecretInvalid("one is needed, or two in a change");
  }
  return secrets.map(checkedSecret);
}

/** The secrets of one receiver from where they are kept: one, or two separated by a space, the newest first. */
export function readWebhookSecrets(value: string): readonly string[]
{
  return checkedSecrets(value.trim().split(/\s+/u));
}

/** The headers of one attempt. The receiver accepts it with any of the secrets. */
export function signWebhook({ id, body, secrets, sentAt }: WebhookToSign): Readonly<Record<string, string>>
{
  return {
    [webhookHeaders.id]: id,
    [webhookHeaders.timestamp]: String(Math.floor(sentAt.getTime() / 1000)),
    [webhookHeaders.signature]: checkedSecrets(secrets)
      .map((secret) => new Webhook(secret).sign(id, sentAt, body)).join(" "),
  };
}

/** The JSON of a notice that is authentic and at most five minutes old. The owner's schema still has to read it. */
export function verifyWebhook({ headers, body, secret }: WebhookToVerify): unknown
{
  const webhook = new Webhook(checkedSecret(secret));
  try
  {
    webhook.verify(body, { ...headers }, { jsonParse: false });
  }
  catch (error)
  {
    if (error instanceof WebhookVerificationError) throw new WebhookRefused(error.message);
    throw error;
  }
  try
  {
    return JSON.parse(body);
  }
  catch
  {
    throw new WebhookRefused("the body is not JSON");
  }
}
