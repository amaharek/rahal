"use client";

import { useTranslations } from "next-intl";
import { useMaps } from "./maps";
import { useNumber } from "./numbers";
import { isolate } from "./share";
import type { Game, Result } from "./types";

/** Results are named the same way everywhere (R-11). */
export function useResultName(): (result: Pick<Result, "won" | "perfect" | "extra">) => string {
  const t = useTranslations("result");
  const n = useNumber();
  return ({ won, perfect, extra }) => {
    if (!won) return t("failed");
    return perfect ? t("perfect") : n(extra, true);
  };
}

const NAMED = new Set(["weekly", "practice", "challenge", "race"]);

/** A game's title, such as "رحّال #24". */
export function useGameTitle(): (game: Game) => string {
  const t = useTranslations();
  const n = useNumber();
  const maps = useMaps();
  return (game) => {
    const name = t("app.name");
    const place = game.map === "world" ? "" : maps.find((m) => m.id === game.map)?.name;
    const map = place ? ` · ${place}` : "";
    const mode = NAMED.has(game.mode) ? ` · ${t(`modes.${game.mode}`)}` : "";
    const number = game.number ? ` ${isolate(`#${n(game.number)}`)}` : "";
    return `${name}${mode}${number}${map}`;
  };
}
