"use client";

import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import { phone } from "./phone";
import { readPref, usePref } from "./prefs";
import type { Game, GameRequest } from "./types";

export type GameHandle = {
  game: Game | null;
  /** A code for `errors.*`: either why the game can't open, or why the last guess was refused. */
  error: string | null;
  busy: boolean;
  guess: (unit: string) => Promise<boolean>;
  hint: () => Promise<void>;
  reopen: () => void;
  clearError: () => void;
};

/** A short buzz that tells the hand how the guess went. */
function feel(game: Game) {
  if (!phone || readPref("buzz") === "off") return;
  const mark = game.guesses.at(-1)?.mark;
  const kind =
    game.status === "won" || game.status === "lost"
      ? game.status
      : mark === "on_track" || mark === "right"
        ? "right"
        : "wrong";
  phone.use((n) => n.buzz(kind));
}

/** Opens a game and plays it. All scoring happens on the server. */
export function useGame(request: GameRequest, endpoint = "/games"): GameHandle {
  const lang = useLocale();
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);
  const level = usePref("level");
  const hard = level === "hard";
  // Read once the page has loaded, so a game never opens with the wrong difficulty.
  const ready = level !== undefined;
  const asked = JSON.stringify({ hard, ...request, lang });
  const opened = useRef("");

  useEffect(() => {
    // A practice game is a new one every time it is opened, so never open it twice.
    if (!ready) return;
    const mine = `${asked}${turn}`;
    if (opened.current === mine) return;
    opened.current = mine;
    setGame(null);
    setError(null);
    // Unless another game has been asked for since.
    const still = () => opened.current === mine;
    api<Game>(endpoint, JSON.parse(asked)).then(
      (found) => still() && setGame(found),
      (e: ApiError) => still() && setError(e.code),
    );
  }, [asked, endpoint, turn, ready]);

  // An app or a tab can sleep for days. Back on a later day, show that day's route. Someone who
  // was halfway through at midnight has an hour to finish, like on the server.
  useEffect(() => {
    if (!game?.next_at) return;
    const ends = Date.parse(game.next_at);
    const grace = game.status === "playing" && game.guesses.length > 0 ? 3_600_000 : 0;
    const wake = () => {
      if (document.visibilityState === "visible" && Date.now() > ends + grace) {
        setTurn((n) => n + 1);
      }
    };
    document.addEventListener("visibilitychange", wake);
    return () => document.removeEventListener("visibilitychange", wake);
  }, [game]);

  const act = useCallback(
    async (path: string, body: unknown) => {
      if (!game) return false;
      setBusy(true);
      setError(null);
      try {
        const next = await api<Game>(`/games/${game.id}/${path}`, body);
        setGame(next);
        if (path === "guesses") feel(next);
        return true;
      } catch (e) {
        const code = e instanceof ApiError ? e.code : "unexpected";
        // The answer to an earlier try may have got lost on the way. If it counted, show it.
        if (code === "repeated" || code === "finished") {
          const saved = await api<Game>(`/games/${game.id}`).catch(() => null);
          if (saved && saved.guesses.length > game.guesses.length) {
            setGame(saved);
            return true;
          }
        }
        setError(code);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [game],
  );

  return {
    game,
    error,
    busy,
    guess: useCallback((unit) => act("guesses", { unit }), [act]),
    hint: useCallback(async () => void (await act("hints", {})), [act]),
    reopen: useCallback(() => setTurn((n) => n + 1), []),
    clearError: useCallback(() => setError(null), []),
  };
}
