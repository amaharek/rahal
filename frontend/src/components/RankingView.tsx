"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { type ApiError, api } from "@/lib/api";
import { count } from "@/lib/counting";
import { useMe } from "@/lib/me";
import { useClock, useNumber } from "@/lib/numbers";
import { usePlaces } from "@/lib/places";
import type { CountryRanking, Me, RankedPlayer, Ranking } from "@/lib/types";
import { CountryTag, Flag } from "./CountryTag";
import { ProfileForm } from "./ProfileForm";
import { ShareButtons } from "./ShareButtons";

const VIEWS = ["world", "mine", "countries"] as const;
const PERIODS = ["day", "week", "all"] as const;
type View = (typeof VIEWS)[number];
type Period = (typeof PERIODS)[number];

/** Rankings of players and of countries (R-31 to R-34). */
export function RankingView() {
  const t = useTranslations();
  const [me, setMe] = useMe();
  const [view, setView] = useState<View>("world");
  const [period, setPeriod] = useState<Period>("day");
  const [version, setVersion] = useState(0);
  useEffect(() => count("open_ranking"), []);

  const views = VIEWS.filter((v) => v !== "mine" || me?.country);
  // Countries have a day and a week, but no all-time table.
  const periods = view === "countries" ? PERIODS.slice(0, 2) : PERIODS;
  const shown = periods.includes(period) ? period : "week";
  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("nav.rankings")}</h1>
      {me && !me.ranked && (
        <Join
          me={me}
          onSaved={(saved) => {
            setMe(saved);
            setVersion((v) => v + 1);
          }}
        />
      )}
      <Tabs
        label={t("ranking.who")}
        options={views.map((v) => [v, t(`ranking.${v}`)])}
        value={view}
        onChange={setView}
      />
      <Tabs
        label={t("ranking.when")}
        options={periods.map((p) => [p, t(`ranking.${p}`)])}
        value={shown}
        onChange={setPeriod}
      />
      {view === "countries" ? (
        <Countries period={shown} />
      ) : (
        <Players
          key={version}
          period={shown}
          country={view === "mine" ? (me?.country ?? null) : null}
          signedIn={me?.signed_in ?? false}
        />
      )}
      <p className="text-soft">{t("ranking.scoring")}</p>
    </div>
  );
}

function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a visible legend
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          className="btn aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function Join({ me, onSaved }: { me: Me; onSaved: (me: Me) => void }) {
  const t = useTranslations();
  return (
    <section className="card space-y-3 bg-tint" aria-labelledby="join">
      <h2 id="join" className="font-bold text-lg">
        {t("ranking.join")}
      </h2>
      <p>{t("ranking.joinNote")}</p>
      {me.signed_in ? (
        <ProfileForm me={me} ranked label={t("ranking.joinNow")} onSaved={onSaved} />
      ) : (
        <Link href="/account" className="btn-main">
          {t("account.signIn")}
        </Link>
      )}
    </section>
  );
}

function Players({
  period,
  country,
  signedIn,
}: {
  period: Period;
  country: string | null;
  signedIn: boolean;
}) {
  const t = useTranslations();
  const n = useNumber();
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(() => {
    setError("");
    const only = country ? `&country=${country}` : "";
    api<Ranking>(`/rankings?period=${period}${only}`).then(setRanking, (e: ApiError) =>
      setError(e.code),
    );
  }, [period, country]);
  useEffect(load, [load]);

  const report = async (row: RankedPlayer) => {
    try {
      await api(`/players/${row.player}/report`, {});
      setNote(t("ranking.reported", { name: row.nickname }));
      load();
    } catch (e) {
      setNote(t(`errors.${(e as ApiError).code}`));
    }
  };

  if (error) {
    return (
      <p role="alert" className="font-semibold text-bad">
        {t(`errors.${error}`)}
      </p>
    );
  }
  if (!ranking) return <p className="text-soft">{t("game.loading")}</p>;
  const { me, players, top, near } = ranking;
  const onReport = signedIn ? report : undefined;
  const text = me
    ? [
        `${t("app.name")} · ${t("nav.rankings")} · ${t(`ranking.${period}`)}`,
        t("ranking.place", { place: n(me.place), players: n(players) }),
        `${window.location.origin}/rankings`,
      ].join("\n")
    : "";
  return (
    <div className="space-y-3">
      {me && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-bold text-lg" data-testid="my-place">
            {t("ranking.place", { place: n(me.place), players: n(players) })}
          </p>
          <ShareButtons text={text} label={t("ranking.share")} />
        </div>
      )}
      <p role="status">{note}</p>
      {players === 0 ? (
        <p className="card text-soft">{t("ranking.none")}</p>
      ) : (
        <Table rows={top} onReport={onReport} />
      )}
      {near.length > 0 && (
        <>
          <h2 className="font-bold">{t("ranking.near")}</h2>
          <Table rows={near} onReport={onReport} />
        </>
      )}
    </div>
  );
}

function Table({
  rows,
  onReport,
}: {
  rows: RankedPlayer[];
  onReport?: (row: RankedPlayer) => void;
}) {
  const t = useTranslations("ranking");
  const n = useNumber();
  const clock = useClock();
  const [asking, setAsking] = useState("");
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full" data-testid="players">
        <thead className="border-line border-b text-sm text-soft">
          <tr>
            <Head>{t("rank")}</Head>
            <Head>{t("player")}</Head>
            <Head>{t("points")}</Head>
            <Head>{t("time")}</Head>
            {onReport && (
              <Head>
                <span className="sr-only">{t("report")}</span>
              </Head>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.player}
              aria-current={r.me || undefined}
              className="border-line border-t first:border-0 aria-[current]:bg-tint aria-[current]:font-bold"
            >
              <td className="px-3 py-2">{n(r.place)}</td>
              <td className="px-3 py-2">
                <span className="flex items-center gap-2">
                  <Flag country={r.country} />
                  <bdi>{r.nickname}</bdi>
                </span>
              </td>
              <td className="px-3 py-2 font-bold">{n(r.points)}</td>
              <td className="px-3 py-2">{clock(r.seconds)}</td>
              {onReport && (
                <td className="px-1 text-end">
                  {!r.me && (
                    <button
                      type="button"
                      className="btn text-sm"
                      onClick={() => {
                        if (asking === r.player) onReport(r);
                        else setAsking(r.player);
                      }}
                      onBlur={() => setAsking("")}
                    >
                      {asking === r.player ? t("reportSure") : t("report")}
                      <span className="sr-only">: {r.nickname}</span>
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Head = ({ children }: { children: React.ReactNode }) => (
  <th scope="col" className="px-3 py-2 text-start font-semibold">
    {children}
  </th>
);

function Countries({ period }: { period: Period }) {
  const t = useTranslations();
  const n = useNumber();
  const places = usePlaces("world");
  const [ranking, setRanking] = useState<CountryRanking | null>(null);
  useEffect(() => {
    api<CountryRanking>(`/rankings/countries?period=${period}`).then(setRanking, () => {});
  }, [period]);
  if (!ranking) return <p className="text-soft">{t("game.loading")}</p>;
  const { countries, fewest } = ranking;
  const text = [
    `${t("app.name")} · ${t("ranking.countries")} · ${t(`ranking.${period}`)}`,
    ...countries
      .slice(0, 5)
      .map((c) => `${n(c.place)}. ${places?.get(c.country)?.name ?? ""} · ${n(c.average)}`),
    typeof window === "undefined" ? "" : `${window.location.origin}/rankings`,
  ].join("\n");
  return (
    <div className="space-y-3">
      <p className="text-soft">{t("ranking.fewest", { count: n(fewest) })}</p>
      {countries.length === 0 ? (
        <p className="card text-soft">{t("ranking.none")}</p>
      ) : (
        <>
          <div className="card overflow-x-auto p-0">
            <table className="w-full">
              <thead className="border-line border-b text-sm text-soft">
                <tr>
                  <Head>{t("ranking.rank")}</Head>
                  <Head>{t("ranking.country")}</Head>
                  <Head>{t("ranking.average")}</Head>
                  <Head>{t("ranking.players")}</Head>
                </tr>
              </thead>
              <tbody>
                {countries.map((c) => (
                  <tr key={c.country} className="border-line border-t first:border-0">
                    <td className="px-3 py-2">{n(c.place)}</td>
                    <td className="px-3 py-2">
                      <CountryTag country={c.country} />
                    </td>
                    <td className="px-3 py-2 font-bold">{n(c.average)}</td>
                    <td className="px-3 py-2">{n(c.players)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ShareButtons text={text} label={t("ranking.share")} />
        </>
      )}
    </div>
  );
}
