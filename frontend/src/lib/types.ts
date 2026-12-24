import type { MultiPolygon } from "geojson";

export type Mark = "on_track" | "right" | "close" | "detour" | "off_land";
export type Status = "playing" | "won" | "lost";

export type Guess = { unit: string; mark: Mark; connected: boolean };

export type Result = {
  won: boolean;
  perfect: boolean;
  extra: number;
  missing: number;
  path: string[];
  missed: string[];
  seconds: number;
};

export type Game = {
  id: string;
  mode: string;
  map: string;
  day: string | null;
  number: number | null;
  start: string;
  end: string;
  blocked: string[];
  limit: number | null;
  hard: boolean;
  status: Status;
  guesses: Guess[];
  hints: { used: number; outlines: MultiPolygon[]; initials: Record<string, string>[] };
  result: Result | null;
  next_at: string | null;
};

/** What to play. Each mode fills in the parts it needs. */
export type GameRequest = {
  mode: string;
  map?: string;
  start?: string;
  end?: string;
  blocked?: string[];
};

export type Place = {
  id: string;
  name: string;
  en: string;
  also: string[];
  flag: string | null;
  continent: string | null;
  endpoint: boolean;
};

/** How many games ended one way. `key` is perfect, 0, 1, 2 … or failed. */
export type Bucket = { key: string; clean: number; hinted: number };

export type Stats = {
  played: number;
  won: number;
  streak: number;
  best_streak: number;
  perfect: number;
  no_hints: number;
  hints: number;
  last_ten: boolean[];
  results: Bucket[];
};

export type Standing = { players: number; results: Bucket[]; mine: string; top_percent: number };
export type Me = { signed_in: boolean; games: number };
