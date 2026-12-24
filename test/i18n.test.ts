import { expect, it } from "vitest";
import { resolveLocale, translate } from "../src/infrastructure/i18n/index.ts";

const catalogs = {
  fallback: "en",
  messages: {
    en: { greeting: "Hello, {name}!", items: "{count, plural, one {# item} other {# items}}" },
    es: { greeting: "¡Hola, {name}!", items: "{count, plural, one {# artículo} other {# artículos}}" },
    "pt-BR": { greeting: "Olá, {name}!", items: "{count, plural, one {# item} other {# itens}}" },
  },
} as const;

const frenchCatalogs = {
  fallback: "fr",
  messages: { fr: { greeting: "Bonjour, {name} !" }, de: { greeting: "Hallo, {name}!" } },
} as const;

it.each([
  ["en", "Hello, Ana!", "2 items"],
  ["es", "¡Hola, Ana!", "2 artículos"],
  ["pt-BR", "Olá, Ana!", "2 itens"],
])("renders the supplied messages in %s", (tag, greeting, items) =>
{
  expect(translate(catalogs, "greeting", tag, { name: "Ana" })).toBe(greeting);
  expect(translate(catalogs, "items", tag, { count: 2 })).toBe(items);
});

it.each([
  ["pt", "pt-BR"],
  ["pt-BR", "pt-BR"],
  ["es", "es"],
  ["es-MX", "es"],
  ["fr", "en"],
  ["", "en"],
  ["not a tag", "en"],
])("resolves the locale tag %j to %s", (tag, locale) =>
{
  expect(resolveLocale(tag, ["en", "es", "pt-BR"], "en")).toBe(locale);
});

it.each([
  ["fr-CA", "Bonjour, Ana !"],
  ["de", "Hallo, Ana!"],
  ["en", "Bonjour, Ana !"],
  ["not a tag", "Bonjour, Ana !"],
])("uses the owner's locales and fallback for the tag %j", (tag, greeting) =>
{
  expect(translate(frenchCatalogs, "greeting", tag, { name: "Ana" })).toBe(greeting);
});
