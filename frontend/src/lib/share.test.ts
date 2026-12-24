import { expect, it } from "vitest";
import { shareText } from "./share";
import type { Guess } from "./types";

const guesses = (["right", "close", "on_track"] as const).map(
  (mark): Guess => ({ unit: "DEU", mark, connected: true }),
);
const parts = { heading: "رحّال #7", notes: ["💡 1"], guesses, url: "https://r.test" };

it("starts the emoji row on the right in right-to-left languages", () => {
  expect(shareText({ ...parts, rtl: true }).split("\n")[1]).toBe("\u200f🟩🟧✅");
  expect(shareText({ ...parts, rtl: false }).split("\n")[1]).toBe("🟩🟧✅");
});

it("names no countries", () => {
  expect(shareText({ ...parts, rtl: true })).not.toContain("DEU");
});

it("wraps long games into rows of ten", () => {
  const long = Array.from({ length: 13 }, () => guesses[0] as Guess);
  expect(shareText({ ...parts, guesses: long, rtl: false }).split("\n")).toHaveLength(5);
});
