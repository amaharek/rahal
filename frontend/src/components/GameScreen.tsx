"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { COLOUR, SIGN } from "@/lib/marks";
import { useNumber } from "@/lib/numbers";
import { usePlaces, useShapes } from "@/lib/places";
import { usePref } from "@/lib/prefs";
import type { Game, GameRequest, Guess } from "@/lib/types";
import { type GameHandle, useGame } from "@/lib/useGame";
import { useGameTitle } from "@/lib/words";
import { BonusRounds } from "./BonusRounds";
import { ChallengeBoard, ChallengeMaker } from "./Challenge";
import { GameMap, type Land } from "./GameMap";
import { GuessBox } from "./GuessBox";
import { Intro } from "./Intro";
import { MyPlace } from "./MyPlace";
import { ResultPanel } from "./ResultPanel";
import { WorldChart } from "./WorldChart";

type Props = {
  request: GameRequest;
  /** Shown above the game, such as the week's special rule. */
  heading?: ReactNode;
  /** Shown inside the result, such as bonus rounds. */
  after?: (game: Game) => ReactNode;
  onAgain?: () => void;
  /** Shown before the guesses, such as the other players in a race. */
  aside?: ReactNode;
  /** Whether hints may be taken at all. */
  hints?: boolean;
};

/** One playable game. Every mode uses this screen. */
export function GameScreen({ request, heading, after, onAgain }: Props) {
  const handle = useGame(request);
  return <Board handle={handle} heading={heading} after={after} onAgain={onAgain} />;
}

export function Board({
  handle,
  heading,
  after,
  onAgain,
  aside,
  hints = true,
}: Omit<Props, "request"> & { handle: GameHandle }) {
  const { game, error, busy, guess, hint, reopen, clearError } = handle;
  const t = useTranslations();
  const n = useNumber();
  const titleOf = useGameTitle();
  const places = usePlaces(game?.map ?? "world");
  const [unknown, setUnknown] = useState(false);
  const hidden = usePref("level") === "hidden";
  const mercator = usePref("projection") === "mercator";
  const nameOf = (id: string) => places?.get(id)?.name ?? "…";
  const lands = useLands(game, nameOf);

  if (!game) {
    return (
      <div className="page" aria-busy={!error}>
        {error ? (
          <div className="card space-y-3" role="alert">
            <p>{t(`errors.${error}`)}</p>
            <button type="button" className="btn" onClick={onAgain ?? reopen}>
              {t("errors.retry")}
            </button>
          </div>
        ) : (
          <p className="text-soft">{t("game.loading")}</p>
        )}
      </div>
    );
  }

  const over = game.status !== "playing";
  const problem = unknown ? t("errors.unknown") : error ? t(`errors.${error}`) : "";
  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 lg:grid-cols-[3fr_2fr] lg:items-start">
      <div className="space-y-3 lg:sticky lg:top-4">
        <div>
          <p className="font-semibold text-soft">{titleOf(game)}</p>
          <h1 className="font-bold text-2xl sm:text-3xl" data-testid="route">
            {t("game.route", { start: nameOf(game.start), end: nameOf(game.end) })}
          </h1>
          {heading}
          {game.rule && (
            <p className="mt-1 rounded-lg bg-tint px-3 py-2 font-semibold" data-testid="rule">
              {t(`rules.${game.rule.kind}`, { name: game.rule.unit ? nameOf(game.rule.unit) : "" })}
            </p>
          )}
          {!game.rule && game.blocked.length > 0 && game.blocked.length <= 4 && (
            <p className="mt-1 text-soft">
              {t("game.avoid", { names: game.blocked.map(nameOf).join(t("list.comma")) })}
            </p>
          )}
        </div>
        {game.hard && !over && <p className="text-soft">{t("game.hard")}</p>}
        {hidden && !over ? (
          <p className="card text-soft">{t("game.hidden")}</p>
        ) : (
          <GameMap lands={lands} mercator={mercator} />
        )}
      </div>

      <div className="space-y-4">
        {aside}
        {!over && !aside && <Intro />}
        {over ? (
          <ResultPanel game={game} nameOf={nameOf} onAgain={onAgain ?? reopen}>
            {(game.mode === "daily" || game.mode === "weekly") && <WorldChart game={game} />}
            {game.mode === "daily" && game.map === "world" && <MyPlace />}
            {game.challenge && <ChallengeBoard code={game.challenge} />}
            {game.map === "world" && (game.mode === "daily" || game.mode === "archive") && (
              <BonusRounds game={game} places={places} />
            )}
            {after?.(game)}
          </ResultPanel>
        ) : (
          <div className="space-y-2">
            <GuessBox
              places={places}
              busy={busy}
              used={new Set(game.guesses.map((g) => g.unit))}
              onPick={(place) => {
                setUnknown(false);
                return guess(place.id);
              }}
              onUnknown={() => setUnknown(true)}
              onType={() => {
                setUnknown(false);
                if (error) clearError();
              }}
            />
            <div className="flex min-h-6 justify-between gap-4">
              <p role="alert" className="font-semibold text-bad" data-testid="problem">
                {problem}
              </p>
              <p className="shrink-0 text-soft" data-testid="counter">
                {game.limit === null
                  ? t("game.countOnly", { used: n(game.guesses.length) })
                  : t("game.count", { used: n(game.guesses.length), total: n(game.limit) })}
              </p>
            </div>
          </div>
        )}
        <GuessList guesses={game.guesses} nameOf={nameOf} />
        {!over && hints && <Hints game={game} busy={busy} onHint={hint} />}
        {(game.mode === "practice" || game.mode === "shared") && <ChallengeMaker game={game} />}
      </div>
    </div>
  );
}

/** Everything on the map: both ends, the guesses, hint outlines, and the answer at the end. */
function useLands(game: Game | null, nameOf: (id: string) => string): Land[] {
  const ids = game
    ? [game.start, game.end, ...game.guesses.map((g) => g.unit), ...(game.result?.path ?? [])]
    : [];
  const shapes = useShapes(game?.map ?? "world", [...new Set(ids)]);
  const names = ids.map(nameOf).join("|");
  const quiet = game?.hard && game.status === "playing";
  // biome-ignore lint/correctness/useExhaustiveDependencies: `names` stands in for nameOf
  return useMemo(() => {
    if (!game) return [];
    const looks = new Map<string, Land["look"]>();
    for (const id of game.result?.missed ?? []) looks.set(id, "missed");
    for (const g of game.guesses) looks.set(g.unit, g.connected ? "joined" : "loose");
    for (const id of [game.start, game.end]) looks.set(id, "end");
    const far = new Set(
      game.guesses.filter((g) => g.mark === "detour" || g.mark === "off_land").map((g) => g.unit),
    );
    const lands = [...looks].flatMap(([id, look]): Land[] => {
      const shape = shapes[id];
      return shape
        ? [{ id, shape, look, name: quiet ? undefined : nameOf(id), far: far.has(id) }]
        : [];
    });
    const hints = game.hints.outlines.map(
      (shape, i): Land => ({ id: `hint-${i}`, shape, look: "outline" }),
    );
    return [...lands, ...hints];
  }, [game, shapes, names, quiet]);
}

export function MarkBadge({ mark, small }: { mark: Guess["mark"]; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-md font-bold text-card ${small ? "size-5 text-xs" : "size-7"}`}
      style={{ background: COLOUR[mark] }}
    >
      {SIGN[mark]}
    </span>
  );
}

function GuessList({ guesses, nameOf }: { guesses: Guess[]; nameOf: (id: string) => string }) {
  const t = useTranslations();
  const latest = useRef<HTMLLIElement>(null);
  const count = guesses.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when a guess is added
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "nearest" });
  }, [count]);
  if (!count) return null;
  return (
    <section aria-labelledby="guesses">
      <h2 id="guesses" className="mb-2 font-semibold">
        {t("game.guesses")}
      </h2>
      <ol className="grid gap-1.5" aria-live="polite" data-testid="guesses">
        {guesses.map((g, i) => (
          <li
            key={g.unit}
            ref={i === count - 1 ? latest : undefined}
            data-mark={g.mark}
            className="flex items-center gap-3 rounded-lg border border-line bg-card px-3 py-2"
          >
            <MarkBadge mark={g.mark} />
            <span className="font-semibold">{nameOf(g.unit)}</span>
            <span className="ms-auto text-sm text-soft">{t(`marks.${g.mark}`)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Hints({ game, busy, onHint }: { game: Game; busy: boolean; onHint: () => void }) {
  const t = useTranslations("hints");
  const locale = useLocale();
  const { used, initials } = game.hints;
  return (
    <section className="card space-y-2" aria-labelledby="hints">
      <h2 id="hints" className="font-semibold">
        {t("title")}
      </h2>
      {used === 0 && <p className="text-soft">{t("note")}</p>}
      {used >= 1 && <p className="text-soft">{t(used >= 2 ? "allShown" : "nextShown")}</p>}
      {initials.length > 0 && (
        <p>
          {t("initials")}{" "}
          <strong className="tracking-widest" data-testid="initials">
            {initials.map((i) => i[locale]).join(" · ")}
          </strong>
        </p>
      )}
      {used < 3 && (
        <button type="button" className="btn" disabled={busy} onClick={onHint}>
          {t(`take${used + 1}`)}
        </button>
      )}
    </section>
  );
}
