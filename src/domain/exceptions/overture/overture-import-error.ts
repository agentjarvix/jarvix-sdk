export class OvertureImportError extends Error
{
  constructor(readonly code: string, readonly retryable = false, options?: ErrorOptions)
  {
    super(code, options);
    this.name = "OvertureImportError";
  }
}
