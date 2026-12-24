/** A secret that cannot sign. It never says the value. */
export class WebhookSecretInvalid extends Error
{
  constructor(reason: string)
  {
    super(`Invalid webhook secret: ${reason}`);
    this.name = "WebhookSecretInvalid";
  }
}
