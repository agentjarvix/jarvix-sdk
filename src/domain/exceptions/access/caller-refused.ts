/** The caller asked for another application, and only a trusted one may. A service answers it with 403. */
export class CallerRefused extends Error
{
  override readonly name = "CallerRefused";

  constructor()
  {
    super("The caller may not ask for another application");
  }
}
