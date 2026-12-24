"use client";

import { useTranslations } from "next-intl";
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

/** A game's title, such as "رحّال #24". */
export function useGameTitle(): (game: Game) => string {
  const t = useTranslations();
  const n = useNumber();
  return (game) => {
    const name = t("app.name");
    const map = game.map === "world" ? "" : ` · ${t(`maps.${game.map}`)}`;
    const number = game.number ? ` ${isolate(`#${n(game.number)}`)}` : "";
    return `${name}${number}${map}`;
  };
}
