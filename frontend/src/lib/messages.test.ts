import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/languages";

type Tree = { [key: string]: string | Tree };

const flat = (tree: Tree, prefix = ""): Record<string, string> =>
  Object.assign(
    {},
    ...Object.entries(tree).map(([k, v]) =>
      typeof v === "string" ? { [prefix + k]: v } : flat(v, `${prefix}${k}.`),
    ),
  );
const load = (locale: string) =>
  flat(JSON.parse(readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8")));
/** The names of the values a message fills in, such as {count}. */
const slots = (text: string) => [...new Set(text.match(/\{\s*\w+/g) ?? [])].sort();

describe("translations", () => {
  const english = load("en");
  it("has one file per language", () => {
    const files = readdirSync(new URL("../../messages", import.meta.url));
    expect(files.sort()).toEqual(locales.map((l) => `${l}.json`).sort());
  });
  it.each(locales)("%s is complete", (locale) => {
    const messages = load(locale);
    expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
    for (const [key, text] of Object.entries(messages)) {
      expect(text.trim(), key).not.toBe("");
      expect(slots(text), key).toEqual(slots(english[key] ?? ""));
    }
  });
});
