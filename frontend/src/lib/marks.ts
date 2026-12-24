import type { Mark } from "./types";

export const EMOJI: Record<Mark, string> = {
  on_track: "✅",
  right: "🟩",
  close: "🟧",
  detour: "🟥",
  off_land: "⬛",
};

/** A shape for each mark, so none of them depends on colour alone (R-39). */
export const SIGN: Record<Mark, string> = {
  on_track: "✓",
  right: "●",
  close: "≈",
  detour: "✕",
  off_land: "∅",
};

export const COLOUR: Record<Mark, string> = {
  on_track: "var(--on-track)",
  right: "var(--right)",
  close: "var(--close)",
  detour: "var(--detour)",
  off_land: "var(--off)",
};
