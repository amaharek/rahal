"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useNumber } from "@/lib/numbers";
import { isolate } from "@/lib/share";
import type { Game, Standing } from "@/lib/types";
import { ResultBars } from "./ResultBars";

/** How everyone did on the same route (R-16). */
export function WorldChart({ game }: { game: Game }) {
  const t = useTranslations("world");
  const n = useNumber();
  const [standing, setStanding] = useState<Standing | null>(null);
  useEffect(() => {
    // The result stands on its own, so a failure here just leaves the chart out.
    api<Standing>(`/games/${game.id}/standing`).then(setStanding, () => {});
  }, [game.id]);
  if (!standing) return null;
  return (
    <section aria-labelledby="world" data-testid="world" className="border-line border-t pt-4">
      <h3 id="world" className="font-semibold">
        {t(game.mode === "weekly" ? "week" : "title")}
      </h3>
      <p className="mb-2">
        {standing.top_percent < 100 && (
          <strong>{t("top", { percent: isolate(`${n(standing.top_percent)}%`) })} </strong>
        )}
        <span className="text-soft">{t("players", { count: n(standing.players) })}</span>
      </p>
      <ResultBars results={standing.results} mine={standing.mine} />
    </section>
  );
}
