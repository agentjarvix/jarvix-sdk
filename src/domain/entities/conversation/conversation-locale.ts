import { z } from "zod";

/** The languages Jarvix writes in; `en` is the source and the fallback. */
export const supportedLocales = ["en", "es", "pt-BR"] as const;

export const LocaleSchema = z.enum(supportedLocales);

export type Locale = z.infer<typeof LocaleSchema>;

export const fallbackLocale: Locale = "en";
