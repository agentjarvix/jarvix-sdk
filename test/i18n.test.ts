import { expect, it } from "vitest";
import { localeForPhoneAddress, resolveLocale, translate } from "../src/infrastructure/i18n/index.ts";

const catalogs = {
  en: { greeting: "Hello, {name}!", items: "{count, plural, one {# item} other {# items}}" },
  es: { greeting: "¡Hola, {name}!", items: "{count, plural, one {# artículo} other {# artículos}}" },
  "pt-BR": { greeting: "Olá, {name}!", items: "{count, plural, one {# item} other {# itens}}" },
};

it.each([
  ["en", "Hello, Ana!", "2 items"],
  ["es", "¡Hola, Ana!", "2 artículos"],
  ["pt-BR", "Olá, Ana!", "2 itens"],
])("renders the supplied messages in %s", (locale, greeting, items) =>
{
  expect(translate(catalogs, "greeting", locale, { name: "Ana" })).toBe(greeting);
  expect(translate(catalogs, "items", locale, { count: 2 })).toBe(items);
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
  expect(resolveLocale(tag)).toBe(locale);
});

it("falls back to English for an unsupported language", () =>
{
  expect(translate(catalogs, "greeting", "fr", { name: "Ana" })).toBe("Hello, Ana!");
});

it.each([
  ["554591234567@s.whatsapp.net", "pt-BR"],
  ["5545912345678:12@s.whatsapp.net", "pt-BR"],
  ["5491123456789@s.whatsapp.net", "es"],
  ["595981123456@s.whatsapp.net", "es"],
  ["34612345678@s.whatsapp.net", "es"],
  ["14155550123@s.whatsapp.net", "en"],
  ["351912345678@s.whatsapp.net", "en"],
  ["123456789012345@lid", "en"],
  ["group@g.us", "en"],
  ["", "en"],
])("derives the Conversation locale from the sender address %s as %s", (address, locale) =>
{
  expect(localeForPhoneAddress(address)).toBe(locale);
});
