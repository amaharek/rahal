"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { LANGUAGES, type Locale } from "@/i18n/languages";
import { Link } from "@/i18n/routing";
import { load } from "@/lib/api";
import { useDays, useNumber } from "@/lib/numbers";
import { setPref } from "@/lib/prefs";
import { questionMarks, useQuestions } from "@/lib/questions";
import { isolate, shareText } from "@/lib/share";
import { siteUrl } from "@/lib/site";
import type { Game, Stats } from "@/lib/types";
import { useGameTitle, useResultName } from "@/lib/words";
import { Countdown } from "./Countdown";
import { Reminder } from "./Reminder";
import { ShareButtons } from "./ShareButtons";

type Props = {
  game: Game;
  nameOf: (id: string) => string;
  onAgain: () => void;
  children?: ReactNode;
};

/** What the player learns at the end, and how they tell their friends (R-11 to R-14). */
export function ResultPanel({ game, nameOf, onAgain, children }: Props) {
  const t = useTranslations();
  const n = useNumber();
  const locale = useLocale() as Locale;
  const nameResult = useResultName();
  const titleOf = useGameTitle();
  const result = game.result;
  const today = game.mode === "daily" && game.map === "world";
  const { ages, questions } = useQuestions(today);
  useEffect(() => setPref("played", true), []);
  if (!result) return null;

  const used = game.guesses.length;
  const site = siteUrl();
  const avoid = game.blocked.length ? `?avoid=${game.blocked.join(",")}` : "";
  const routeLink = `${site}/r/${game.map}/${game.start}-${game.end}${avoid}`;
  // Everyone gets the same route in these modes, so the link opens the mode itself.
  const shared: Record<string, string> = {
    daily: game.map === "world" ? "" : `/play/${game.map}`,
    archive: `/archive/${game.map}/${game.day}`,
    weekly: "/weekly",
    challenge: `/c/${game.challenge}`,
    race: "/race",
  };
  const link = game.mode in shared ? `${site}${shared[game.mode]}` : routeLink;
  const score = isolate(`${n(used)}/${game.limit === null ? "∞" : n(game.limit)}`);
  const text = shareText({
    heading: `${titleOf(game)} · ${nameResult(result)} · ${score}`,
    guesses: game.guesses,
    notes: [
      game.hints.used ? `💡 ${t("share.hints", { count: n(game.hints.used) })}` : "",
      game.hard ? `💪 ${t("share.hard")}` : "",
      today && questions?.done ? `${t("nav.questions")}: ${questionMarks(questions)}` : "",
    ],
    url: link,
    rtl: LANGUAGES[locale].dir === "rtl",
  });

  return (
    <section className="card space-y-4" aria-labelledby="result">
      <div>
        <h2 id="result" className="font-bold text-3xl">
          {result.won && `${t("result.arrived")} `}
          <span data-testid="result" className={result.won ? "text-brand" : ""}>
            {nameResult(result)}
          </span>
        </h2>
        <p className="mt-1">
          {result.won
            ? t(result.perfect ? "result.perfectNote" : "result.wonNote", {
                count: n(used),
                shortest: n(result.path.length),
              })
            : t("result.failedNote", { count: n(result.missed.length) })}
        </p>
        {game.mode === "daily" && <Streak map={game.map} />}
      </div>

      <ShareButtons text={text} main label={t("share.result")} />

      {today && (ages === "" || (questions && !questions.done)) && (
        <Link href="/questions" className="btn w-full bg-tint">
          {t("questions.play")}
        </Link>
      )}

      <div>
        <h3 className="font-semibold">{t("result.shortest")}</h3>
        <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="answer">
          {[game.start, ...result.path, game.end].map((id, i) => (
            <li key={id} className="flex items-center gap-2">
              {i > 0 && (
                <span aria-hidden className="text-soft rtl:-scale-x-100">
                  →
                </span>
              )}
              <span
                className={
                  result.missed.includes(id)
                    ? "font-semibold text-bad underline decoration-dashed underline-offset-4"
                    : "font-semibold"
                }
              >
                {nameOf(id)}
              </span>
            </li>
          ))}
        </ol>
        {result.missed.length > 0 && (
          <p className="mt-2 text-soft">
            {t("result.missed", { names: result.missed.map(nameOf).join(t("list.comma")) })}
          </p>
        )}
      </div>

      {game.mode !== "race" && (
        <details>
          <summary className="font-semibold">{t("share.route")}</summary>
          <p className="my-2 text-soft">{t("share.routeNote")}</p>
          <ShareButtons
            text={`${t("share.dare", { start: nameOf(game.start), end: nameOf(game.end) })}\n${game.mode === "weekly" ? link : routeLink}`}
          />
        </details>
      )}

      {children}

      {game.next_at ? (
        <div className="space-y-3 border-line border-t pt-4">
          <Countdown until={game.next_at} onDone={onAgain} />
          {game.mode === "daily" && <Reminder />}
        </div>
      ) : game.mode === "archive" ? (
        <Link href={`/archive?map=${game.map}`} className="btn">
          {t("archive.another")}
        </Link>
      ) : game.mode === "challenge" || game.mode === "race" ? null : (
        <button type="button" className="btn" onClick={onAgain}>
          {t("result.again")}
        </button>
      )}
    </section>
  );
}

/** Days in a row, once there are at least two. */
function Streak({ map }: { map: string }) {
  const t = useTranslations("result");
  const writeDays = useDays();
  const [days, setDays] = useState(0);
  useEffect(() => load<Stats>(`/stats?map=${map}`, (stats) => setDays(stats.streak)), [map]);
  if (days < 2) return null;
  return (
    <p className="mt-1 font-semibold" data-testid="streak">
      🔥 {t("streak", { days: writeDays(days) })}
    </p>
  );
}
