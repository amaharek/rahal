import type { Place } from "./types";

/** Letters that look or sound the same to the person typing (PRD R-08). */
const SAME: Record<string, string> = {
  ة: "ه",
  ہ: "ه",
  ھ: "ه",
  ۃ: "ه",
  ى: "ي",
  ی: "ي",
  ې: "ي",
  ے: "ي",
  ک: "ك",
  گ: "ك",
  ڤ: "ف",
  چ: "ج",
  پ: "ب",
  ں: "ن",
  ٱ: "ا",
  ء: "",
  ـ: "",
  ı: "i",
  ø: "o",
  ł: "l",
  đ: "d",
  ß: "ss",
  æ: "ae",
  œ: "oe",
};

/** Words that say what kind of region it is, not which one. */
const KIND = new Set(
  "محافظه ولايه منطقه جهه اقليم استان governorate province region gouvernorat provincia gobernacion provinsi ili bolgesi"
    .split(" ")
    .filter(Boolean),
);

/** The same letters, whatever keyboard they were typed on. */
const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/./gu, (c) => SAME[c] ?? c)
    .replace(/[\u200b-\u200f\u2066-\u2069]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Reduces a name to the part that identifies it. */
export function simplify(text: string): string {
  const words = plain(text).split(" ");
  const named = words.filter((w) => !KIND.has(w));
  return (named.length ? named : words).map((w) => w.replace(/^ال(?=..)/, "")).join(" ");
}

/** The first key is the name people see. */
export type Entry = { place: Place; keys: string[]; article: boolean };

export const buildIndex = (places: Place[]): Entry[] =>
  places.map((place) => ({
    place,
    keys: [...new Set([place.name, place.en, ...place.also].map(simplify))],
    article: plain(place.name).startsWith("ال"),
  }));

/** Lower is better. */
function score(key: string, typed: string): number {
  if (key === typed) return 0;
  if (key.startsWith(typed)) return 1;
  if (key.includes(` ${typed}`)) return 2;
  if (typed.length >= 3 && key.includes(typed)) return 3;
  if (typed.length >= 4 && oneSlip(key.slice(0, typed.length + 1), typed)) return 4;
  return Number.POSITIVE_INFINITY;
}

/** Whether two words differ by one wrong, missing or extra letter. */
function oneSlip(a: string, b: string): boolean {
  let start = 0;
  while (start < b.length && a[start] === b[start]) start++;
  const rest = (s: string, skip: number) => s.slice(start + skip);
  const same = (x: string, y: string) => x === y || x.startsWith(y);
  return (
    same(rest(a, 1), rest(b, 1)) || same(rest(a, 0), rest(b, 1)) || same(rest(a, 1), rest(b, 0))
  );
}

export function search(index: Entry[], text: string, most = 6): Place[] {
  const typed = simplify(text);
  if (!typed) return [];
  const article = plain(text).startsWith("ال");
  return index
    .map((entry) => {
      const [shown = Number.POSITIVE_INFINITY, ...others] = entry.keys.map((k) => score(k, typed));
      const best = Math.min(shown, ...others);
      // "الجز" means Algeria (الجزائر) before the Bahamas, whose other name is "جزر البهاما".
      const surprise = Number(shown > best) * 2 + Number(article && !entry.article);
      return { place: entry.place, best, surprise };
    })
    .filter((r) => r.best < Number.POSITIVE_INFINITY)
    .sort(
      (a, b) =>
        a.best - b.best || a.surprise - b.surprise || a.place.name.length - b.place.name.length,
    )
    .slice(0, most)
    .map((r) => r.place);
}
