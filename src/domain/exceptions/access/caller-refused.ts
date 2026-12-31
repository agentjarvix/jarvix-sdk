/** The caller asked for another platform, and only a trusted one may. A service answers it with 403. */
export class CallerRefused extends Error
{
  override readonly name = "CallerRefused";

  constructor()
  {
    super("The caller may not ask for another platform");
  }
}
