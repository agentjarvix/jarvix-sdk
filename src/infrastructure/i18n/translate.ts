import { match } from "@formatjs/intl-localematcher";
import { IntlMessageFormat } from "intl-messageformat";

export type MessageValues = Readonly<Record<string, string | number>>;

/** The same messages in each locale. */
export type MessageCatalogs<MessageKey extends string, Locale extends string> = Readonly<
  Record<Locale, Readonly<Record<MessageKey, string>>>
>;

/** The messages of one owner, who chooses the locales and which of them is the fallback. */
export interface MessageCatalogSet<MessageKey extends string, Locale extends string>
{
  readonly fallback: NoInfer<Locale>;
  readonly messages: MessageCatalogs<MessageKey, Locale>;
}

/** The locale for a BCP 47 tag: an exact language-region match, then its language, then the fallback. */
export function resolveLocale<Locale extends string>(
  tag: string,
  locales: readonly Locale[],
  fallback: NoInfer<Locale>,
): Locale
{
  try
  {
    const matched = match([tag], locales, fallback);
    return locales.find((locale) => locale === matched) ?? fallback;
  }
  catch (error)
  {
    // A tag that is not BCP 47 cannot match any locale.
    if (error instanceof RangeError) return fallback;
    throw error;
  }
}

/** Renders one ICU MessageFormat message in the catalog locale that matches the tag. */
export function translate<MessageKey extends string, Locale extends string>(
  catalogs: MessageCatalogSet<MessageKey, Locale>,
  key: MessageKey,
  tag: string,
  values?: MessageValues,
): string
{
  const messages = new Map(Object.entries<Readonly<Record<MessageKey, string>>>(catalogs.messages));
  const locale = resolveLocale(tag, [...messages.keys()], catalogs.fallback);
  const catalog = messages.get(locale) ?? catalogs.messages[catalogs.fallback];
  return new IntlMessageFormat(catalog[key], locale).format(values).toString();
}
