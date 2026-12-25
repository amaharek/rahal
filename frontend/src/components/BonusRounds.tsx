"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type ApiError, api } from "@/lib/api";
import { useNumber } from "@/lib/numbers";
import type { Bonus, Game, MatchRound, Place } from "@/lib/types";
import { GuessBox } from "./GuessBox";

type Places = Map<string, Place> | null;

/** Two extra rounds after the daily (R-21, R-22). They load when opened, and change no stats. */
export function BonusRounds({ game, places }: { game: Game; places: Places }) {
  const t = useTranslations();
  const [bonus, setBonus] = useState<Bonus | null>(null);
  const [error, setError] = useState("");
  const open = () => {
    if (bonus) return;
    setError("");
    api<Bonus>(`/games/${game.id}/bonus`).then(setBonus, (e: ApiError) => setError(e.code));
  };
  return (
    <details className="border-line border-t pt-4" onToggle={(e) => e.currentTarget.open && open()}>
      <summary className="font-semibold">{t("bonus.title")}</summary>
      {error && (
        <p role="alert" className="mt-2 font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      {bonus && (
        <div className="mt-3 space-y-6">
          {bonus.match.length > 0 && <Matching game={game} rounds={bonus.match} places={places} />}
          {bonus.common && <CommonGround game={game} common={bonus.common} places={places} />}
        </div>
      )}
    </details>
  );
}

function Matching({ game, rounds, places }: { game: Game; rounds: MatchRound[]; places: Places }) {
  const t = useTranslations("bonus");
  const [kind, setKind] = useState(rounds[0]?.kind);
  const round = rounds.find((r) => r.kind === kind);
  return (
    <section aria-labelledby="matching" className="space-y-3">
      <h3 id="matching" className="font-bold">
        {t("match")}
      </h3>
      <p className="text-soft">{t("matchNote")}</p>
      <div className="flex flex-wrap gap-2">
        {rounds.map((r) => (
          <button
            key={r.kind}
            type="button"
            className="btn aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
            aria-pressed={r.kind === kind}
            onClick={() => setKind(r.kind)}
          >
            {t(r.kind)}
          </button>
        ))}
      </div>
      {round && <MatchForm key={round.kind} game={game} round={round} places={places} />}
    </section>
  );
}

function MatchForm({ game, round, places }: { game: Game; round: MatchRound; places: Places }) {
  const t = useTranslations("bonus");
  const n = useNumber();
  const write = useOptionText();
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [score, setScore] = useState<{ right: number; total: number } | null>(null);
  const [error, setError] = useState(false);
  const pick = (unit: string, option: number) => {
    setScore(null);
    setPicks((old) => ({ ...old, [unit]: option }));
  };
  const check = () =>
    api<{ right: number; total: number }>(`/games/${game.id}/bonus/match`, {
      kind: round.kind,
      picks,
    }).then(
      (s) => {
        setError(false);
        setScore(s);
      },
      () => setError(true),
    );
  const done = score !== null && score.right === score.total;
  const full = round.units.every((u) => picks[u] !== undefined);
  return (
    <div className="space-y-3" data-testid={`match-${round.kind}`}>
      {round.units.map((unit) => {
        const name = places?.get(unit)?.name ?? "…";
        return round.kind === "flag" ? (
          <fieldset key={unit}>
            <legend className="font-semibold">{name}</legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {round.options.map((flag, i) => (
                <label
                  key={flag}
                  className="cursor-pointer rounded border-3 border-transparent has-checked:border-brand has-focus-visible:outline-3 has-focus-visible:outline-ends"
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`${round.kind}-${unit}`}
                    aria-label={t("flagNumber", { number: n(i + 1) })}
                    checked={picks[unit] === i}
                    onChange={() => pick(unit, i)}
                  />
                  {/* biome-ignore lint/performance/noImgElement: small vector files we serve */}
                  <img
                    src={`/flags/${flag}.svg`}
                    alt=""
                    width={44}
                    height={33}
                    className="rounded-sm border border-line"
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <label key={unit} className="grid gap-1 sm:grid-cols-2 sm:items-center">
            <span className="font-semibold">{name}</span>
            <select
              className="field"
              value={picks[unit] ?? ""}
              onChange={(e) => pick(unit, Number(e.target.value))}
            >
              <option value="" disabled>
                {t("choose")}
              </option>
              {round.options.map((option, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the index is the answer
                <option key={i} value={i}>
                  {write(option)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-main" disabled={!full || done} onClick={check}>
          {t("check")}
        </button>
        <p role="status" className="font-semibold" data-testid="score">
          {error && t("failed")}
          {score &&
            (done ? t("allRight") : t("right", { right: n(score.right), total: n(score.total) }))}
        </p>
      </div>
    </div>
  );
}

function useOptionText() {
  const locale = useLocale();
  const n = useNumber();
  return (option: string | string[] | number | { title: string; ar?: string }): string => {
    if (typeof option === "number") return n(option);
    if (Array.isArray(option)) {
      const names = new Intl.DisplayNames([locale], { type: "language" });
      return new Intl.ListFormat(locale, { type: "unit" }).format(
        option.map((code) => names.of(code) ?? code),
      );
    }
    if (typeof option === "string") return option;
    return (locale === "ar" && option.ar) || option.title;
  };
}

function CommonGround({
  game,
  common,
  places,
}: {
  game: Game;
  common: NonNullable<Bonus["common"]>;
  places: Places;
}) {
  const t = useTranslations();
  const n = useNumber();
  const factText = useFactText(places);
  const nameOf = (id: string) => places?.get(id)?.name ?? "…";
  const [found, setFound] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[] | null>(null);
  const [note, setNote] = useState("");
  const done = answers !== null || found.length === common.total;

  const guess = async (place: Place) => {
    if (found.includes(place.id)) {
      setNote(t("errors.repeated"));
      return true;
    }
    try {
      const url = `/games/${game.id}/bonus/common`;
      const { right } = await api<{ right: boolean }>(url, { unit: place.id });
      if (right) setFound((all) => [...all, place.id]);
      setNote(t(right ? "bonus.yes" : "bonus.no", { name: place.name }));
      return true;
    } catch (e) {
      setNote(t(`errors.${(e as ApiError).code}`));
      return false;
    }
  };

  return (
    <section aria-labelledby="common" className="space-y-3">
      <h3 id="common" className="font-bold">
        {t("bonus.common")}
      </h3>
      <p>{t("bonus.commonNote", { start: nameOf(game.start), end: nameOf(game.end) })}</p>
      <ul className="list-disc ps-6 font-semibold" data-testid="facts">
        {common.facts.map((fact) => (
          <li key={fact}>{factText(fact)}</li>
        ))}
      </ul>
      {!done && (
        <GuessBox
          places={places}
          used={new Set(found)}
          label={t("bonus.another")}
          onPick={guess}
          onUnknown={() => setNote(t("errors.unknown"))}
          onType={() => setNote("")}
        />
      )}
      <p role="status" data-testid="common-note">
        {note}{" "}
        <span className="text-soft">
          {t("bonus.found", { found: n(found.length), total: n(common.total) })}
        </span>
      </p>
      <ul className="flex flex-wrap gap-2">
        {(answers ?? found).map((id) => (
          <li
            key={id}
            className={`rounded-lg border px-3 py-1 font-semibold ${found.includes(id) ? "border-brand bg-tint" : "border-line border-dashed"}`}
          >
            {nameOf(id)}
          </li>
        ))}
      </ul>
      {!done && (
        <button
          type="button"
          className="btn"
          onClick={() =>
            api<{ answers: string[] }>(`/games/${game.id}/bonus/common/answers`).then(
              (all) => setAnswers(all.answers),
              (e: ApiError) => setNote(t(`errors.${e.code}`)),
            )
          }
        >
          {t("bonus.giveUp")}
        </button>
      )}
    </section>
  );
}

/** Turns "sea:red" into "On the Red Sea". Language names come from the browser. */
function useFactText(places: Places) {
  const t = useTranslations();
  const locale = useLocale();
  return (fact: string): string => {
    const [kind = "", what = ""] = fact.split(":");
    switch (kind) {
      case "language": {
        const names = new Intl.DisplayNames([locale], { type: "language" });
        return t("facts.language", { name: names.of(what) ?? what });
      }
      case "border":
        return t("facts.border", { name: places?.get(what)?.name ?? "…" });
      case "continent":
        return t("facts.continent", { name: t(`continents.${what}`) });
      default:
        return t(`facts.${what || kind}`);
    }
  };
}
