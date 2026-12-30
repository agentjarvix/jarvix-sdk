/** An event of the stream is not what the contract says. Asking for it again would bring the same one. */
export class WebEventUnreadable extends Error
{
  override readonly name = "WebEventUnreadable";

  /** `id` is the number of the message, and is empty for an event that is not stored. */
  constructor(readonly event: string, readonly id: string, cause: unknown)
  {
    super(`The web channel sent an event that cannot be read (${event}${id === "" ? "" : ` ${id}`})`, {
      cause,
    });
  }
}
