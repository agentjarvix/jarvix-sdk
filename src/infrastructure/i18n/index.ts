export {
  fallbackLocale,
  type Locale,
  LocaleSchema,
  supportedLocales,
} from "../../domain/entities/conversation/conversation-locale.ts";
export { localeForPhoneAddress } from "./phone-locale.ts";
export { type MessageCatalogs, type MessageValues, resolveLocale, translate } from "./translate.ts";
