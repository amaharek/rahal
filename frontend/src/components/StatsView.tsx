"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LANGUAGES, type Locale } from "@/i18n/languages";
import { Link } from "@/i18n/routing";
import { api, load } from "@/lib/api";
import { useMaps } from "@/lib/maps";
import { useNumber } from "@/lib/numbers";
import { isolate } from "@/lib/share";
import { siteUrl } from "@/lib/site";
import type { Me, Stats } from "@/lib/types";
import { MapSelect } from "./MapSelect";
import { ResultBars } from "./ResultBars";
import { ShareButtons } from "./ShareButtons";

export function StatsView() {
  const t = useTranslations();
  const n = useNumber();
  const rtl = LANGUAGES[useLocale() as Locale].dir === "rtl";
  const [map, setMap] = useState("world");
  const [weekly, setWeekly] = useState(false);
  const mapName = useMaps().find((m) => m.id === map)?.name ?? "";
  const [stats, setStats] = useState<Stats | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    return load(weekly ? "/stats?mode=weekly" : `/stats?map=${map}`, setStats, setError);
  }, [map, weekly]);
  useEffect(() => {
    api<Me>("/me").then(setMe, () => {});
  }, []);

  const percent = (part: number, whole: number) =>
    isolate(`${n(whole ? Math.round((100 * part) / whole) : 0)}%`);
  const cards = stats && [
    ["played", n(stats.played)],
    ["winRate", percent(stats.won, stats.played)],
    ["streak", n(stats.streak)],
    ["bestStreak", n(stats.best_streak)],
    ["perfectRate", percent(stats.perfect, stats.played)],
    ["cleanRate", percent(stats.no_hints, stats.played)],
    ["hintsUsed", n(stats.hints)],
    ["lastTen", percent(stats.last_ten.filter(Boolean).length, stats.last_ten.length)],
  ];
  const text =
    cards &&
    [
      `${t("app.name")} · ${t("stats.title")} · ${weekly ? t("nav.weekly") : mapName}`,
      ...cards.map(([key, value]) => `${rtl ? "\u200f" : ""}${t(`stats.${key}`)}: ${value}`),
      siteUrl(),
    ].join("\n");

  return (
    <div className="page space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-bold text-2xl">{t("stats.title")}</h1>
        {!weekly && <MapSelect value={map} onChange={setMap} />}
      </div>
      <div className="flex gap-2">
        {[false, true].map((choice) => (
          <button
            key={String(choice)}
            type="button"
            className="btn aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
            aria-pressed={weekly === choice}
            onClick={() => setWeekly(choice)}
          >
            {t(choice ? "nav.weekly" : "stats.daily")}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      {me && !me.signed_in && me.games > 0 && (
        <p className="card bg-tint">
          {t("stats.guest")}{" "}
          <Link href="/account" className="font-semibold underline">
            {t("nav.account")}
          </Link>
        </p>
      )}
      {stats?.played === 0 && (
        <div className="card space-y-3" data-testid="no-stats">
          <p>{t("stats.none")}</p>
          <Link
            href={weekly ? "/weekly" : map === "world" ? "/" : `/play/${map}`}
            className="btn-main"
          >
            {t(weekly ? "nav.weekly" : "nav.daily")}
          </Link>
        </div>
      )}
      {stats && stats.played > 0 && cards && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="stats">
            {cards.map(([key, value]) => (
              <div key={key} className="card flex flex-col-reverse">
                <dt className="text-sm text-soft">{t(`stats.${key}`)}</dt>
                <dd className="font-bold text-2xl" data-testid={key}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <section className="card" aria-labelledby="results">
            <h2 id="results" className="mb-2 font-bold">
              {t("stats.results")}
            </h2>
            <ResultBars results={stats.results} />
          </section>
          <p className="text-soft">{t(weekly ? "stats.weeklyNote" : "stats.note")}</p>
          <ShareButtons text={text ?? ""} label={t("stats.share")} />
        </>
      )}
    </div>
  );
}
