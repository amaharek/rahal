"use client";

import { useSyncExternalStore } from "react";
import { phone } from "./phone";

/** Choices kept on this device. */
export type Prefs = {
  theme: "auto" | "light" | "dark" | "contrast";
  digits: "auto" | "arab" | "latn";
  counting: "ask" | "yes" | "no";
  /** Harder ways to play. Only one can be on at a time (R-25). */
  level: "normal" | "hard" | "hidden";
  projection: "even" | "mercator";
  /** Who the questions are for: under 12, 12 to 17, or older. Empty until the player says. */
  ages: "" | "kids" | "teens" | "adults";
  /** Pinned maps, by id, with commas between. */
  pins: string;
  /** Whether a game was finished here. Until then, we don't ask anything of a new player. */
  played: boolean;
  /** Vibration after each guess, in the apps. */
  buzz: "on" | "off";
  /** When the apps' daily notification comes, such as "09:00". Empty for none. */
  reminder: string;
  /** The language the app opens in. The website remembers it in a cookie. */
  lang: string;
};

const DEFAULTS: Prefs = {
  theme: "auto",
  digits: "auto",
  counting: "ask",
  level: "normal",
  projection: "even",
  ages: "",
  pins: "",
  played: false,
  buzz: "on",
  reminder: "",
  lang: "",
};
const listeners = new Set<() => void>();

export function readPref<K extends keyof Prefs>(key: K): Prefs[K] {
  try {
    const saved = localStorage.getItem(`rahal.${key}`);
    if (saved === null) return DEFAULTS[key];
    return (typeof DEFAULTS[key] === "boolean" ? saved === "true" : saved) as Prefs[K];
  } catch {
    return DEFAULTS[key];
  }
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  try {
    localStorage.setItem(`rahal.${key}`, String(value));
  } catch {
    // Private windows may refuse storage. The choice then lasts until the page closes.
  }
  if (key === "theme") {
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme =
      value === "auto" ? (dark ? "dark" : "light") : String(value);
  }
  for (const tell of listeners) tell();
  keepCopy();
}

/** Phones save a page's own storage late, and may clear it, so the apps keep a copy elsewhere. */
function keepCopy() {
  if (!phone) return;
  const ours = Object.entries(localStorage).filter(([key]) => key.startsWith("rahal."));
  phone.use((n) => n.savePrefs(JSON.stringify(Object.fromEntries(ours))));
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};

/** The saved choice, or undefined while the server's HTML is still on screen. */
export function usePref<K extends keyof Prefs>(key: K): Prefs[K] | undefined {
  return useSyncExternalStore<Prefs[K] | undefined>(
    subscribe,
    () => readPref(key),
    () => undefined,
  );
}
