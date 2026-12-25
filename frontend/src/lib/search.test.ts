import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildIndex, search } from "./search";
import type { Place } from "./types";

type Unit = { names: Record<string, string>; aliases: Record<string, string[]> };

function index(map: string, lang: string) {
  const file = new URL(`../../../data/packs/${map}/pack.json`, import.meta.url);
  const units: Record<string, Unit> = JSON.parse(readFileSync(file, "utf8")).units;
  return buildIndex(
    Object.entries(units).map(
      ([id, u]) =>
        ({
          id,
          name: u.names[lang],
          en: u.names.en,
          also: [...(u.aliases[lang] ?? []), ...(u.aliases.en ?? [])],
        }) as Place,
    ),
  );
}

const first = (map: string, lang: string, text: string) => search(index(map, lang), text)[0]?.id;

describe("search finds a country the way people type it", () => {
  it.each([
    ["ar", "الأردن", "JOR"],
    ["ar", "الاردن", "JOR"],
    ["ar", "اردن", "JOR"],
    ["ar", "اسبانيا", "ESP"],
    ["ar", "إسبانيا", "ESP"],
    ["ar", "المانيا", "DEU"],
    ["ar", "سوريه", "SYR"],
    ["ar", "ليبيا", "LBY"],
    ["ar", "مالى", "MLI"],
    ["ar", "مِصْر", "EGY"],
    ["ar", "امريكا", "USA"],
    ["ar", "الولايات المتحدة", "USA"],
    ["ar", "الإمارات", "ARE"],
    ["ar", "عمان", "OMN"],
    ["ar", "النيجر", "NER"],
    ["ar", "نيجر", "NER"],
    ["ar", "الجز", "DZA"],
    ["ar", "الما", "DEU"],
    ["ar", "السع", "SAU"],
    ["ar", "kyrgyz", "KGZ"],
    ["ar", "قرغيزستان", "KGZ"],
    ["fa", "تركيه", "TUR"],
    ["fa", "پاکستان", "PAK"],
    ["ur", "ترکیہ", "TUR"],
    ["ur", "تركي", "TUR"],
    ["tr", "ispanya", "ESP"],
    ["tr", "İSPANYA", "ESP"],
    ["tr", "IRAK", "IRQ"],
    ["tr", "ırak", "IRQ"],
    ["es", "espana", "ESP"],
    ["es", "mexico", "MEX"],
    ["fr", "egypte", "EGY"],
    ["fr", "etats unis", "USA"],
    ["en", "ivory", "CIV"],
    ["en", "cote divoire", "CIV"],
    ["en", "kyrgystan", "KGZ"],
  ])("%s: %s", (lang, text, id) => {
    expect(first("world", lang, text)).toBe(id);
  });

  it.each([
    ["egypt", "محافظة أسوان", "EG-ASN"],
    ["egypt", "اسوان", "EG-ASN"],
    ["tunisia", "ولاية صفاقس", "TN-61"],
    ["saudi", "منطقة عسير", "SA-14"],
  ])("%s: %s", (map, text, id) => {
    expect(first(map, "ar", text)).toBe(id);
  });

  it("finds every country by its own exact name, in every language", () => {
    for (const lang of ["ar", "ur", "fa", "en", "es", "tr", "fr", "id"]) {
      const entries = index("world", lang);
      for (const { place } of entries) {
        expect(search(entries, place.name)[0]?.id, `${lang} ${place.name}`).toBe(place.id);
      }
    }
  });

  it("answers well within 100 ms", () => {
    const entries = index("world", "ar");
    const began = performance.now();
    for (let i = 0; i < 20; i++) search(entries, "جمهوريه");
    expect((performance.now() - began) / 20).toBeLessThan(20);
  });

  it("offers nothing for nonsense", () => {
    expect(first("world", "ar", "ققققق")).toBeUndefined();
  });
});
