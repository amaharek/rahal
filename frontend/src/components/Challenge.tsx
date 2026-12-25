"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { type ApiError, api } from "@/lib/api";
import { count } from "@/lib/counting";
import { useMaps } from "@/lib/maps";
import { useMe } from "@/lib/me";
import { useClock, useNumber } from "@/lib/numbers";
import { siteUrl } from "@/lib/site";
import type { Challenge, Game } from "@/lib/types";
import { withAddress } from "@/lib/withAddress";
import { useResultName } from "@/lib/words";
import { Flag } from "./CountryTag";
import { GameScreen } from "./GameScreen";
import { ProfileForm } from "./ProfileForm";
import { ShareButtons } from "./ShareButtons";

const linkTo = (code: string) => `${siteUrl()}/c/${code}`;

/** Turns the route on screen, with its settings, into a link for friends (R-35). */
export function ChallengeMaker({ game }: { game: Game }) {
  const t = useTranslations();
  const [me, setMe] = useMe();
  const [code, setCode] = useState(game.challenge);
  const [naming, setNaming] = useState(false);
  const [error, setError] = useState("");
  const make = async () => {
    setError("");
    try {
      setCode((await api<{ code: string }>("/challenges", { game: game.id })).code);
      setNaming(false);
      count("open_challenge");
    } catch (e) {
      setError((e as ApiError).code);
    }
  };
  if (!me) return null;
  return (
    <section className="card space-y-3" aria-labelledby="challenge">
      <h2 id="challenge" className="font-semibold">
        {t("challenge.title")}
      </h2>
      {code ? (
        <>
          <p className="text-soft">{t("challenge.ready")}</p>
          <p>
            <bdi dir="ltr" className="break-all font-semibold" data-testid="challenge-link">
              {linkTo(code)}
            </bdi>
          </p>
          <ShareButtons text={`${t("challenge.invite")}\n${linkTo(code)}`} main />
          <ChallengeBoard code={code} />
        </>
      ) : naming ? (
        <ProfileForm
          me={me}
          label={t("challenge.make")}
          onSaved={(saved) => {
            setMe(saved);
            make();
          }}
        />
      ) : (
        <>
          <p className="text-soft">{t("challenge.note")}</p>
          <button
            type="button"
            className="btn"
            onClick={() => (me.nickname ? make() : setNaming(true))}
          >
            {t("challenge.make")}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
    </section>
  );
}

/** How everyone did on one challenge. It keeps itself fresh while it is on screen. */
export function ChallengeBoard({ code }: { code: string }) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  useEffect(() => {
    const load = () => api<Challenge>(`/challenges/${code}`).then(setChallenge, () => {});
    load();
    const timer = setInterval(load, 10_000);
    return () => clearInterval(timer);
  }, [code]);
  return challenge && <Entries challenge={challenge} />;
}

function Entries({ challenge }: { challenge: Challenge }) {
  const t = useTranslations("challenge");
  const n = useNumber();
  const clock = useClock();
  const nameResult = useResultName();
  return (
    <section aria-labelledby="entries">
      <h2 id="entries" className="mb-2 font-semibold">
        {t("board")}
      </h2>
      <ol className="grid gap-1.5" data-testid="entries">
        {challenge.entries.map((e, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: two friends may share a nickname
            key={`${e.nickname}${i}`}
            aria-current={e.me || undefined}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line px-3 py-2 aria-[current]:bg-tint"
          >
            <span className="w-5 text-soft">{e.points === null ? "…" : n(i + 1)}</span>
            <Flag country={e.country} />
            <bdi className="font-semibold">{e.nickname}</bdi>
            <span className="ms-auto flex items-center gap-3">
              {e.points === null ? (
                <span className="text-soft">{t("playing")}</span>
              ) : (
                <>
                  <span>
                    {nameResult({
                      won: e.status === "won",
                      perfect: e.perfect,
                      extra: e.extra ?? 0,
                    })}
                  </span>
                  {e.hints > 0 && (
                    <span title={t("usedHints", { count: n(e.hints) })}>
                      <span aria-hidden>💡{n(e.hints)}</span>
                      <span className="sr-only">{t("usedHints", { count: n(e.hints) })}</span>
                    </span>
                  )}
                  <span className="text-soft">{clock(e.seconds ?? 0)}</span>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What a friend sees when they open the link. */
export const ChallengePage = withAddress(OneChallenge);

function OneChallenge({ code }: { code: string }) {
  const t = useTranslations();
  const n = useNumber();
  const maps = useMaps();
  const [me, setMe] = useMe();
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const load = useCallback(() => {
    api<Challenge>(`/challenges/${encodeURIComponent(code)}`).then(
      (found) => {
        setChallenge(found);
        // Back for another look, or in the middle of a game: go straight to it.
        if (found.entries.some((e) => e.me)) setPlaying(true);
      },
      (e: ApiError) => setError(e.code),
    );
  }, [code]);
  useEffect(load, [load]);
  useEffect(() => count("open_challenge"), []);

  if (playing) return <GameScreen request={{ mode: "challenge", challenge: code }} />;
  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("modes.challenge")}</h1>
      {error && (
        <p role="alert" className="card font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      {challenge && me && (
        <>
          <section className="card space-y-3">
            <p>{t("challenge.welcome")}</p>
            <ul className="list-disc space-y-1 ps-6">
              <li>
                {t("maps.label")}: {maps.find((m) => m.id === challenge.map)?.name}
              </li>
              <li>
                {t("challenge.guesses", {
                  count: challenge.limit === null ? "∞" : n(challenge.limit),
                })}
              </li>
              {challenge.hard && <li>{t("game.hard")}</li>}
            </ul>
            {me.nickname ? (
              <button type="button" className="btn-main" onClick={() => setPlaying(true)}>
                {t("challenge.play")}
              </button>
            ) : (
              <ProfileForm
                me={me}
                label={t("challenge.play")}
                onSaved={(saved) => {
                  setMe(saved);
                  setPlaying(true);
                }}
              />
            )}
          </section>
          <Entries challenge={challenge} />
        </>
      )}
    </div>
  );
}
