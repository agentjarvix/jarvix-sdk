/** The provider's keys were never read, so no access can be checked. It says nothing about the access itself. */
export class AccessKeysUnavailable extends Error
{
  override readonly name = "AccessKeysUnavailable";

  constructor(cause: unknown)
  {
    super("The access provider's keys could not be read", { cause });
  }
}
