/** A notice that did not come from who holds the secret, was changed on the way, or is too old. */
export class WebhookRefused extends Error
{
  constructor(reason: string)
  {
    super(`Webhook refused: ${reason}`);
    this.name = "WebhookRefused";
  }
}
