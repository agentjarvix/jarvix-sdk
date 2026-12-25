import { z } from "zod";

function supportedLocale(locale: string): boolean
{
  try
  {
    return new Intl.Locale(locale).toString() === locale;
  }
  catch
  {
    return false;
  }
}

/** A named IANA time zone; a fixed offset ignores daylight saving. */
function supportedTimeZone(timeZone: string): boolean
{
  if (/^[+-]/u.test(timeZone)) return false;
  try
  {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  }
  catch
  {
    return false;
  }
}

const notBlank = /\S/u;

/** The application's own identifier for something of its own, such as a tenant or a person. */
export const ExternalIdSchema = z.string().max(200).regex(notBlank);

export const NameSchema = z.string().max(200).regex(notBlank);

/** A sentence or a short paragraph. */
export const ShortTextSchema = z.string().max(1_000).regex(notBlank);

export const TextSchema = z.string().max(4_000).regex(notBlank);

export const LongTextSchema = z.string().max(20_000).regex(notBlank);

/** Any valid language tag, such as pt-BR. */
export const LocaleSchema = z.string().max(100).refine(supportedLocale, "Unsupported language");

export const TimeZoneSchema = z.string().max(100).refine(supportedTimeZone, "Unsupported time zone");

/** US dollars as decimal text, such as "150.00", because a number would round them. */
export const UsdSchema = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/u);

/** An instant that an application sends, with its offset. */
export const InstantSchema = z.iso.datetime({ offset: true });

/** An instant that the Runtime sends, always in UTC. */
export const UtcInstantSchema = z.iso.datetime();

/** How long the application has to answer a question before the Runtime asks the tenant's team. */
export const AnswerMinutesSchema = z.int().positive();

/** A place in a list, given by the Runtime and sent back as it came. */
export const CursorSchema = z.string().min(1).max(500);

/** A value that this version of the SDK does not know, because the Runtime is newer. */
export const UnknownValueSchema = z.string().transform(() => "UNKNOWN" as const);
