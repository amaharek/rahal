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
  rule: { kind: "avoid" | "coast" | "border"; unit: string | null } | null;
  challenge: string | null;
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
  day?: string;
  continent?: string;
  challenge?: string;
  extra?: "default" | "none" | "unlimited";
  /** Only practice sets this. Everywhere else the choice in Settings counts. */
  hard?: boolean;
};

export type Place = {
  id: string;
  name: string;
  /** What the map calls it, where the full name would cover its neighbours. */
  short: string;
  en: string;
  also: string[];
  flag: string | null;
  continent: string | null;
  endpoint: boolean;
  /** Whether players can represent it. */
  country: boolean;
  /** Its neighbours. */
  near: string[];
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

export type ArchiveDay = { day: string; number: number; result: string | null };

export type MatchRound =
  | { kind: "flag"; units: string[]; options: string[] }
  | { kind: "language"; units: string[]; options: string[][] }
  | { kind: "anthem"; units: string[]; options: { title: string; ar?: string }[] }
  | { kind: "population"; units: string[]; options: number[] };

export type Bonus = { match: MatchRound[]; common: { facts: string[]; total: number } | null };

export type Standing = { players: number; results: Bucket[]; mine: string; top_percent: number };
export type Me = {
  signed_in: boolean;
  games: number;
  nickname: string | null;
  country: string | null;
  ranked: boolean;
  country_free_at: string | null;
};

export type RoomSettings = {
  map: string;
  continent: string | null;
  extra: "default" | "none" | "unlimited";
  hard: boolean;
  hints: boolean;
};
export type Racer = {
  number: number;
  nickname: string;
  country: string;
  online: boolean;
  wins: number;
  racing: boolean;
  marks: Mark[];
  status: Status | null;
  place: number | null;
  seconds: number | null;
  hints: number;
  /** Only once the race is over. */
  route: string[] | null;
};
export type Room = {
  code: string;
  settings: RoomSettings;
  race: number;
  phase: "lobby" | "countdown" | "racing" | "over";
  /** Milliseconds from the moment this was sent. */
  starts_in: number | null;
  ends_in: number | null;
  host: number | null;
  you: number | null;
  players: Racer[];
  answer: { map: string; start: string; end: string; path: string[] } | null;
};

export type RankedPlayer = {
  place: number;
  player: string;
  nickname: string;
  country: string;
  points: number;
  seconds: number;
  me: boolean;
};
export type Ranking = {
  players: number;
  top: RankedPlayer[];
  near: RankedPlayer[];
  me: RankedPlayer | null;
};
export type RankedCountry = { place: number; country: string; average: number; players: number };
export type CountryRanking = { fewest: number; countries: RankedCountry[] };

export type Entry = {
  nickname: string;
  country: string;
  status: Status;
  perfect: boolean;
  extra: number | null;
  hints: number;
  points: number | null;
  seconds: number | null;
  me: boolean;
};
export type Challenge = {
  code: string;
  map: string;
  limit: number | null;
  hard: boolean;
  entries: Entry[];
};

export type City = { city: string; name: string; country: string; at: [number, number] };
export type Question = {
  id: string;
  ask: "born" | "died" | "founded" | "capital" | "landmark" | "event" | "name" | "was" | "before";
  about: string;
  choices: { id: string; name: string }[];
  /** Wrong cities, with how far the right one is and which way: 0 is north, 90 is east. */
  tries: (City & { km: number; way: number })[];
  /** Only once it was found, or both tries are used. */
  answer: (City & { right: boolean; fact: string; more: string }) | null;
};
export type Questions = { day: string; questions: Question[]; done: boolean; next_at: string };
