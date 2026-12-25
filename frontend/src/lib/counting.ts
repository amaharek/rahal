import { api } from "./api";
import { readPref } from "./prefs";

type What = "visit" | "share" | "open_ranking" | "open_challenge" | "open_race" | "open_questions";

/** Counts a use of something, only for people who said yes to it (R-40). */
export function count(name: What) {
  if (readPref("counting") !== "yes") return;
  api("/events", { name, lang: document.documentElement.lang }).catch(() => {});
}
