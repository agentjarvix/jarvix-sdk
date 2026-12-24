/** A resource of a tool's result that is not a file. It never says the content. */
export class FileResourceInvalid extends Error
{
  constructor(reason: string)
  {
    super(`Invalid file resource: ${reason}`);
    this.name = "FileResourceInvalid";
  }
}
