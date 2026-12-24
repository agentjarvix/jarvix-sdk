import { parsePhoneNumberFromString } from "libphonenumber-js";
import { fallbackLocale, type Locale } from "../../domain/entities/conversation/conversation-locale.ts";

const spanishSpeakingCountries: ReadonlySet<string> = new Set([
  "AR",
  "BO",
  "CL",
  "CO",
  "CR",
  "CU",
  "DO",
  "EC",
  "ES",
  "GQ",
  "GT",
  "HN",
  "MX",
  "NI",
  "PA",
  "PE",
  "PR",
  "PY",
  "SV",
  "UY",
  "VE",
]);

/**
 * Brazil writes `pt-BR`, a Spanish-speaking country `es`, every other country, an unparsable number or an address
 * that is not a phone number `en`. The address is a phone number, optionally with a WhatsApp device and host.
 */
export function localeForPhoneAddress(address: string): Locale
{
  const [user = "", host = "s.whatsapp.net"] = address.split("@");
  if (host !== "s.whatsapp.net") return fallbackLocale;
  const digits = (user.split(":")[0] ?? "").replace(/\D/gu, "");
  const country = digits === "" ? undefined : parsePhoneNumberFromString(`+${digits}`)?.country;
  if (country === "BR") return "pt-BR";
  return country !== undefined && spanishSpeakingCountries.has(country) ? "es" : fallbackLocale;
}
