/** The Runtime refused what the page asked for, and asking again changes nothing. */
export class WebChannelRefused extends Error
{
  override readonly name = "WebChannelRefused";

  constructor(readonly status: number, readonly code: string | null)
  {
    super(`The web channel refused the request (${String(status)}${code === null ? "" : `, ${code}`})`);
  }
}
