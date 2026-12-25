"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/routing";
import { count } from "@/lib/counting";
import { useDate, useNumber } from "@/lib/numbers";
import { usePlaces, useShapes } from "@/lib/places";
import { setPref } from "@/lib/prefs";
import { questionMark, questionMarks, solution, useQuestions } from "@/lib/questions";
import { siteUrl } from "@/lib/site";
import type { Question, Questions } from "@/lib/types";
import { Countdown } from "./Countdown";
import { GameMap, type Land, type Pin } from "./GameMap";
import { MarkBadge } from "./GameScreen";
import { ShareButtons } from "./ShareButtons";

const WAYS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

/** Three questions a day about Arab and Muslim history and geography (R-42). */
export function QuestionsView() {
  const t = useTranslations();
  const n = useNumber();
  const writeDate = useDate();
  const { ages, questions: today, error, busy, answer, reopen } = useQuestions();
  /** The question on screen. Without a choice, the first one that is still open. */
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => count("open_questions"), []);

  if (ages === "") return <HowOld />;
  if (!today) {
    return (
      <div className="page space-y-3">
        {error ? (
          <div className="card space-y-3" role="alert">
            <p>{t(`errors.${error}`)}</p>
            <button type="button" className="btn" onClick={reopen}>
              {t("errors.retry")}
            </button>
          </div>
        ) : (
          <p className="text-soft">{t("game.loading")}</p>
        )}
      </div>
    );
  }

  const total = today.questions.length;
  const open = today.questions.findIndex((q) => !q.answer);
  const at = chosen ?? (open < 0 ? total : open);
  const question = today.questions[at];
  return (
    <div className="page space-y-4">
      <header>
        <p className="font-semibold text-soft">
          {t("nav.questions")} · {writeDate(today.day, { day: "numeric", month: "long" })}
        </p>
        <ol className="mt-2 flex gap-1.5" aria-hidden>
          {today.questions.map((q, i) => (
            <li
              key={q.id}
              className={`h-1.5 flex-1 rounded-full ${q.answer || i === at ? "bg-brand" : "bg-line"}`}
            />
          ))}
        </ol>
      </header>
      {question ? (
        <Asked
          key={question.id}
          question={question}
          number={t("questions.number", { number: n(at + 1), total: n(total) })}
          busy={busy}
          error={error}
          onPick={(city) => {
            setChosen(at);
            answer(question.id, city);
          }}
          onNext={() => setChosen(today.done ? total : null)}
          last={today.done}
        />
      ) : (
        <Summary
          today={today}
          onAgain={() => {
            setChosen(null);
            reopen();
          }}
        />
      )}
    </div>
  );
}

/** Asked once, before the first question. The answer can be changed in the settings. */
function HowOld() {
  const t = useTranslations();
  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("settings.ages.title")}</h1>
      <p>{t("questions.ages")}</p>
      <div className="grid gap-2">
        {(["kids", "teens", "adults"] as const).map((ages) => (
          <button
            key={ages}
            type="button"
            className="btn"
            data-ages={ages}
            onClick={() => setPref("ages", ages)}
          >
            {t(`settings.ages.${ages}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Asked({
  question,
  number,
  busy,
  error,
  onPick,
  onNext,
  last,
}: {
  question: Question;
  number: string;
  busy: boolean;
  error: string;
  onPick: (city: string) => void;
  onNext: () => void;
  last: boolean;
}) {
  const t = useTranslations();
  const n = useNumber();
  const { tries, answer } = question;
  const places = usePlaces("world");
  const latest = tries.at(-1);
  // The choices are old names, and the question already says which city it is.
  const naming = question.ask === "before";
  const wrong = new Set(tries.map((x) => x.city));
  // Once it is answered, the buttons that no longer matter make room for the map.
  const choices = question.choices.filter(
    (c) => !answer || c.id === answer.city || wrong.has(c.id),
  );
  const far = latest && (latest.km < 100 ? latest.km : Math.round(latest.km / 10) * 10);
  const verdict =
    answer &&
    (answer.right ? (tries.length ? "second" : "first") : naming ? "missedName" : "missed");
  return (
    <>
      <div>
        <p className="text-soft">{number}</p>
        <h1 className="mt-1">
          <span className="block text-lg">{t(`questions.ask.${question.ask}`)}</span>{" "}
          <span className="block font-bold text-2xl sm:text-3xl" data-testid="about">
            {question.about}
          </span>
        </h1>
      </div>

      <div className="grid grid-cols-2 gap-2" data-testid="choices">
        {choices.map(({ id, name }) => {
          const right = answer?.city === id;
          return (
            <button
              key={id}
              type="button"
              className="btn min-h-14 text-lg disabled:opacity-100"
              disabled={busy || answer !== null || wrong.has(id)}
              data-city={id}
              onClick={() => onPick(id)}
            >
              {right && <MarkBadge mark="on_track" small />}
              {wrong.has(id) && <MarkBadge mark="detour" small />}
              <span className={wrong.has(id) ? "text-soft line-through" : ""}>{name}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}

      {!latest && !answer && <p className="text-soft">{t("questions.note")}</p>}
      <div role="status" className="space-y-3">
        {!answer && latest && (
          <p data-testid="clue">
            {naming
              ? t("questions.other", {
                  old: question.choices.find((c) => c.id === latest.city)?.name ?? "",
                  city: latest.name,
                })
              : t("questions.away", {
                  city: latest.name,
                  km: n(far ?? 0),
                  way: t(`questions.way.${WAYS[Math.round(latest.way / 45) % 8]}`),
                })}{" "}
            <strong>{t("questions.again")}</strong>
          </p>
        )}
        {answer && verdict && (
          <div className="space-y-1" data-testid="fact">
            <p className="font-bold text-lg">
              {t(`questions.${verdict}`)}{" "}
              <span className="text-brand">
                {solution(question)}
                {!naming && `${t("list.comma")}${places?.get(answer.country)?.name ?? "…"}`}
              </span>
            </p>
            <p>{answer.fact}</p>
          </div>
        )}
        {answer && (
          <section className="card space-y-1" aria-labelledby="more" data-testid="more">
            <h2 id="more" className="font-semibold">
              {t("questions.more")}
            </h2>
            <p>{answer.more}</p>
          </section>
        )}
      </div>

      {answer && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn-main grow text-lg" onClick={onNext}>
            {t(last ? "questions.finish" : "questions.next")}
          </button>
          <Link href={`/feedback?about=${question.id}`} className="py-2 text-soft underline">
            {t("questions.report")}
          </Link>
        </div>
      )}
      <CityMap question={question} />
    </>
  );
}

/** Where the cities are: the tried ones, and in the end the right one with its country. */
function CityMap({ question: { ask, tries, answer } }: { question: Question }) {
  const t = useTranslations("questions");
  const places = usePlaces("world");
  const countries = [...tries, ...(answer ? [answer] : [])].map((c) => c.country);
  const near = countries.flatMap((id) => places?.get(id)?.near ?? []);
  const ids = [...new Set([...countries, ...near])];
  const shapes = useShapes("world", ids);
  const own = new Set(countries).size;
  const key = ids.join();
  const lands = useMemo(
    () =>
      key.split(",").flatMap((id, i): Land[] => {
        const shape = shapes[id];
        return shape ? [{ id, shape, look: i < own ? "plain" : "around" }] : [];
      }),
    [key, own, shapes],
  );
  const pins = useMemo(
    () => [
      ...tries.map((x): Pin => {
        const way = answer || ask === "before" ? undefined : x.way;
        return { id: x.city, at: x.at, name: x.name, look: "wrong", way };
      }),
      ...(answer
        ? [{ id: answer.city, at: answer.at, name: answer.name, look: "right" } satisfies Pin]
        : []),
    ],
    [ask, tries, answer],
  );
  // The country first, or the map would jump when it arrives.
  if (!pins.length || !countries.every((id) => shapes[id])) return null;
  return <GameMap lands={lands} pins={pins} label={t("map")} />;
}

function Summary({ today, onAgain }: { today: Questions; onAgain: () => void }) {
  const t = useTranslations();
  const marks = questionMarks(today);
  return (
    <section className="space-y-4" aria-labelledby="done">
      <h1 id="done" className="font-bold text-3xl">
        {t("questions.done")}{" "}
        <span aria-hidden data-testid="marks">
          {marks}
        </span>
      </h1>
      <ShareButtons
        text={`${t("app.name")} · ${t("nav.questions")}\n${marks}\n${siteUrl()}/questions`}
        main
        label={t("share.result")}
      />
      <ol className="space-y-2">
        {today.questions.map((q) => {
          const mark = questionMark(q);
          return (
            <li key={q.id} className="card space-y-1">
              <p className="flex items-center gap-2 font-semibold">
                {mark && <MarkBadge mark={mark} small />}
                <span>
                  {q.about}: <span className="text-brand">{solution(q)}</span>
                </span>
              </p>
              <p className="text-soft">{q.answer?.fact}</p>
              <details>
                <summary className="py-2 font-semibold">{t("questions.more")}</summary>
                <p>{q.answer?.more}</p>
              </details>
            </li>
          );
        })}
      </ol>
      <Countdown
        until={today.next_at}
        onDone={onAgain}
        label={t("questions.countdown")}
        ready={t("questions.ready")}
      />
      <Link href="/" className="btn">
        {t("nav.daily")}
      </Link>
    </section>
  );
}
