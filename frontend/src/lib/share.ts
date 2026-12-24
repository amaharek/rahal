import { EMOJI } from "./marks";
import type { Guess } from "./types";

const RIGHT_TO_LEFT = "\u200f";
const ISOLATE = "\u2066";
const END = "\u2069";

/** Keeps "+2" and "7/11" in one piece inside a right-to-left sentence. */
export const isolate = (text: string) => `${ISOLATE}${text}${END}`;

type Parts = {
  heading: string;
  notes: string[];
  guesses: Guess[];
  url: string;
  rtl: boolean;
};

/** The text people paste into a group chat. It never names a country (R-12). */
export function shareText({ heading, notes, guesses, url, rtl }: Parts): string {
  const rows: string[] = [];
  for (let i = 0; i < guesses.length; i += 10) {
    const row = guesses
      .slice(i, i + 10)
      .map((g) => EMOJI[g.mark])
      .join("");
    // Emoji have no direction of their own, so a chat app would lay the row out left to right.
    rows.push(rtl ? RIGHT_TO_LEFT + row : row);
  }
  return [heading, ...rows, ...notes, url].filter(Boolean).join("\n");
}
