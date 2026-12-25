"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useNumber } from "@/lib/numbers";
import type { Ranking } from "@/lib/types";

/** After the daily: where this result landed, or an invitation to join. */
export function MyPlace() {
  const t = useTranslations("ranking");
  const n = useNumber();
  const [ranking, setRanking] = useState<Ranking | null>(null);
  useEffect(() => {
    api<Ranking>("/rankings").then(setRanking, () => {});
  }, []);
  if (!ranking) return null;
  const { me, players } = ranking;
  return (
    <p className="border-line border-t pt-4">
      {me && <strong>{t("place", { place: n(me.place), players: n(players) })} </strong>}
      <Link href="/rankings" className="font-semibold underline">
        {t(me ? "see" : "invite")}
      </Link>
    </p>
  );
}
