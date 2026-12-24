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
