import { match } from "@formatjs/intl-localematcher";
import { IntlMessageFormat } from "intl-messageformat";
import {
  fallbackLocale,
  type Locale,
  supportedLocales,
} from "../../domain/entities/conversation/conversation-locale.ts";

export type MessageValues = Readonly<Record<string, string | number>>;

/** One message per key in each supported locale. The project that owns the messages supplies them. */
export type MessageCatalogs<MessageKey extends string> = Readonly<
  Record<Locale, Readonly<Record<MessageKey, string>>>
>;

/** The supported locale for a BCP 47 tag: an exact language-region match, then its language, then `en`. */
export function resolveLocale(tag: string): Locale
{
  try
  {
    const matched = match([tag], supportedLocales, fallbackLocale);
    return supportedLocales.find((locale) => locale === matched) ?? fallbackLocale;
  }
  catch (error)
  {
    // A tag that is not BCP 47 cannot match any supported language.
    if (error instanceof RangeError) return fallbackLocale;
    throw error;
  }
}

/** Renders one ICU MessageFormat message in the locale's language, falling back to `en`. */
export function translate<MessageKey extends string>(
  catalogs: MessageCatalogs<MessageKey>,
  key: MessageKey,
  locale: string,
  values?: MessageValues,
): string
{
  const resolved = resolveLocale(locale);
  return new IntlMessageFormat(catalogs[resolved][key], resolved).format(values).toString();
}
