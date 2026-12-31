import { z } from "zod";

const maximumDepth = 20;
const maximumBytes = 16 * 1024;
const jsonSchemaDialect = "https://json-schema.org/draft/2020-12/schema";

interface NestedValue
{
  readonly value: unknown;
  readonly depth: number;
}

/** Without recursion, so that a deeply nested value is refused instead of exhausting the stack. */
function fitsDepth(root: unknown): boolean
{
  const pending: NestedValue[] = [{ value: root, depth: 1 }];
  for (let nested = pending.pop(); nested !== undefined; nested = pending.pop())
  {
    if (typeof nested.value !== "object" || nested.value === null) continue;
    if (nested.depth > maximumDepth) return false;
    for (const value of Object.values(nested.value)) pending.push({ value, depth: nested.depth + 1 });
  }
  return true;
}

export function fitsBytes(value: unknown): boolean
{
  return new TextEncoder().encode(JSON.stringify(value)).length <= maximumBytes;
}

/** Whether every reference stays in the schema itself, so that validating with it never fetches a URL. */
function refersOnlyToItself(schema: unknown): boolean
{
  const pending = [schema];
  while (pending.length > 0)
  {
    const value = pending.pop();
    if (typeof value !== "object" || value === null) continue;
    for (const [key, nested] of Object.entries(value))
    {
      if (typeof nested !== "string") pending.push(nested);
      else if ((key === "$ref" || key === "$dynamicRef") && !nested.startsWith("#")) return false;
      else if (key === "$schema" && nested !== jsonSchemaDialect) return false;
    }
  }
  return true;
}

/**
 * Whether no text is matched against a pattern: one written by an app could take the Runtime's process forever.
 * A property may still be named `pattern` or `format`, because its value is then a schema and not a text.
 */
function hasNoPattern(schema: unknown): boolean
{
  const pending = [schema];
  while (pending.length > 0)
  {
    const value = pending.pop();
    if (typeof value !== "object" || value === null) continue;
    for (const [key, nested] of Object.entries(value))
    {
      if (key === "patternProperties" || key === "propertyNames") return false;
      if (typeof nested !== "string") pending.push(nested);
      else if (key === "pattern" || (key === "format" && nested === "regex")) return false;
    }
  }
  return true;
}

/** Settings of one capability. The Runtime checks them against the capability's own manifest. */
export const CapabilitySettingsSchema = z.record(z.string(), z.unknown())
  .refine(fitsDepth, { error: "The settings are nested too deeply.", abort: true })
  .refine(fitsBytes, { error: "The settings are too large.", abort: true })
  .pipe(z.record(z.string(), z.json()));

/** What the page of an app sends to one of its own routes. */
export const RouteBodySchema = z.record(z.string(), z.unknown())
  .refine(fitsDepth, { error: "The body is nested too deeply.", abort: true })
  .refine(fitsBytes, { error: "The body is too large.", abort: true })
  .pipe(z.record(z.string(), z.json()));

/** The app's own id of what a person has open on a page. */
export const WebContextIdSchema = z.string().min(1).max(64);

/** What a person has open on a page. Everything but its id is the app's own. */
export const WebMessageContextSchema = z.record(z.string(), z.unknown())
  .refine(fitsDepth, { error: "The context is nested too deeply.", abort: true })
  .refine(fitsBytes, { error: "The context is larger than 16 KB.", abort: true })
  .pipe(z.looseObject({ id: WebContextIdSchema }).catchall(z.json()));

/** The shape of the data an app wants back: a JSON Schema 2020-12 of an object, used only to validate. */
export const ResultSchemaSchema = z.looseObject({ type: z.literal("object") })
  .refine(fitsDepth, { error: "The schema is nested too deeply.", abort: true })
  .refine(fitsBytes, { error: "The schema is too large.", abort: true })
  .refine(refersOnlyToItself, { error: "The schema refers to something outside itself.", abort: true })
  .refine(hasNoPattern, {
    error: "The schema cannot use pattern, patternProperties, propertyNames or the regex format.",
    abort: true,
  })
  .pipe(z.looseObject({ type: z.literal("object") }).catchall(z.json()));
