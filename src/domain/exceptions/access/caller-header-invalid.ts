/** A header that says for whom the call is made is missing or cannot be read. A service answers it with 400. */
export class CallerHeaderInvalid extends Error
{
  override readonly name = "CallerHeaderInvalid";

  /** It carries only the header's name, never its value. */
  constructor(readonly header: string)
  {
    super(`The header ${header} is missing or not valid`);
  }
}
