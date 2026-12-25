"use client";

import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import { usePref } from "./prefs";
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
    if (opened.current === `${asked}${turn}`) return;
    opened.current = `${asked}${turn}`;
    setGame(null);
    setError(null);
    api<Game>(endpoint, JSON.parse(asked)).then(setGame, (e: ApiError) => setError(e.code));
  }, [asked, endpoint, turn, ready]);

  const act = useCallback(
    async (path: string, body: unknown) => {
      if (!game) return false;
      setBusy(true);
      setError(null);
      try {
        setGame(await api<Game>(`/games/${game.id}/${path}`, body));
        return true;
      } catch (e) {
        setError(e instanceof ApiError ? e.code : "unexpected");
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
