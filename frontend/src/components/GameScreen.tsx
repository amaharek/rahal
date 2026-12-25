"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/routing";
import { COLOUR, SIGN } from "@/lib/marks";
import { useNumber } from "@/lib/numbers";
import { usePlaces, useShapes } from "@/lib/places";
import { usePref } from "@/lib/prefs";
import type { Game, GameRequest, Guess } from "@/lib/types";
import { type GameHandle, useGame } from "@/lib/useGame";
import { useGameTitle, useResultName } from "@/lib/words";
import { BonusRounds } from "./BonusRounds";
import { ChallengeBoard, ChallengeMaker } from "./Challenge";
import { GameMap, type Land } from "./GameMap";
import { GuessBox } from "./GuessBox";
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
  /** Shown beside the game, such as the other players in a race. */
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
  const nameResult = useResultName();
  const [unknown, setUnknown] = useState(false);
  const map = useRef<HTMLDivElement>(null);
  const hidden = usePref("level") === "hidden";
  const mercator = usePref("projection") === "mercator";
  const nameOf = (id: string) => places?.get(id)?.name ?? "…";
  const lands = useLands(game, (id) => places?.get(id)?.short ?? "…");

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
  const won = game.result?.won;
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
          <div ref={map} className="scroll-mt-[calc(var(--edge-top)+0.5rem)]">
            <GameMap
              lands={lands}
              mercator={mercator}
              route={won ? [game.start, ...(game.result?.path ?? []), game.end] : undefined}
              stamp={
                won && (
                  <p aria-hidden className="stamp">
                    <span className="text-xs">{t("app.name")}</span>
                    <span className="text-lg">{game.result && nameResult(game.result)}</span>
                  </p>
                )
              }
            />
          </div>
        )}
      </div>

      <div className="space-y-4">
        {over && aside}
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
            {game.guesses.length === 0 && (
              <p>
                {t("intro.line")}{" "}
                <Link href="/help" className="whitespace-nowrap underline">
                  {t("nav.help")}
                </Link>
              </p>
            )}
            <GuessBox
              places={places}
              busy={busy}
              label={game.map === "world" ? t("game.country") : undefined}
              used={new Set(game.guesses.map((g) => g.unit))}
              onPick={(place) => {
                setUnknown(false);
                return guess(place.id);
              }}
              onFocus={() => keepInView(map.current)}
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
                  : game.guesses.length === 0
                    ? t("game.available", { total: n(game.limit) })
                    : t("game.count", { used: n(game.guesses.length), total: n(game.limit) })}
              </p>
            </div>
          </div>
        )}
        <GuessList guesses={game.guesses} nameOf={nameOf} />
        {!over && aside}
        {!over && hints && <Hints game={game} busy={busy} onHint={hint} />}
        {(game.mode === "practice" || game.mode === "shared") && <ChallengeMaker game={game} />}
      </div>
    </div>
  );
}

/** On a phone, the keyboard takes half the screen. The map and the box should share the rest. */
function keepInView(map: HTMLElement | null) {
  const screen = window.visualViewport;
  if (!map || !screen || window.innerWidth >= 1024) return;
  // The keyboard needs a moment to open.
  setTimeout(() => {
    const box = document.activeElement?.getBoundingClientRect();
    if (box && (map.getBoundingClientRect().top < 0 || box.bottom > screen.height)) {
      map.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, 350);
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
    const lands = new Map<string, Pick<Land, "look" | "joined" | "fresh">>();
    for (const id of game.result?.missed ?? []) lands.set(id, { look: "missed" });
    // Every guess lands in its own place at once, in the colour of its mark, whatever the order.
    for (const [i, { unit, mark, connected }] of game.guesses.entries()) {
      const fresh = i === game.guesses.length - 1 && game.status === "playing";
      lands.set(unit, { look: mark, joined: connected, fresh });
    }
    lands.set(game.start, { look: "end", joined: true });
    lands.set(game.end, { look: "end", joined: game.status === "won" });
    const drawn = [...lands].flatMap(([id, land]): Land[] => {
      const shape = shapes[id];
      return shape ? [{ id, shape, ...land, name: quiet ? undefined : nameOf(id) }] : [];
    });
    const hints = game.hints.outlines.map(
      (shape, i): Land => ({ id: `hint-${i}`, shape, look: "outline" }),
    );
    return [...drawn, ...hints];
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

/** The latest guess with what its mark means, then all of them in as little room as possible. */
function GuessList({ guesses, nameOf }: { guesses: Guess[]; nameOf: (id: string) => string }) {
  const t = useTranslations();
  const latest = guesses.at(-1);
  if (!latest) return null;
  return (
    <section aria-labelledby="guesses" className="space-y-2">
      <h2 id="guesses" className="sr-only">
        {t("game.guesses")}
      </h2>
      <p role="status" className="flex items-center gap-2" data-testid="latest">
        <MarkBadge mark={latest.mark} />
        <span>
          <strong>{nameOf(latest.unit)}</strong>: {t(`marks.${latest.mark}`)}
        </span>
      </p>
      <ol className="flex flex-wrap gap-1.5" data-testid="guesses">
        {guesses.map((g) => (
          <li
            key={g.unit}
            data-mark={g.mark}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-card py-1 ps-1 pe-2"
          >
            <MarkBadge mark={g.mark} small />
            <span className="sr-only">{t(`marks.${g.mark}`)}: </span>
            {nameOf(g.unit)}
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
