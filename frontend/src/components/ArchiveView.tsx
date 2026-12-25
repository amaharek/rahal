"use client";

import { useRouter as useNextRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { type ApiError, api } from "@/lib/api";
import { useDate, useNumber } from "@/lib/numbers";
import type { ArchiveDay } from "@/lib/types";
import { MapSelect } from "./MapSelect";

/** The first day of the week: 0 is Sunday. Everyone else here starts on Monday. */
const WEEK_STARTS: Record<string, number> = { ar: 6, fa: 6, ur: 0, en: 0 };
const pad = (value: number) => String(value).padStart(2, "0");
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** Moves a "2026-12" by whole months. */
export function shiftMonth(month: string, by: number): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  const at = year * 12 + number - 1 + by;
  return `${Math.floor(at / 12)}-${pad((at % 12) + 1)}`;
}

/** Every past daily, on a calendar (R-19). */
export const ArchiveView = () => (
  <Suspense>
    <Calendar />
  </Suspense>
);

function Calendar() {
  const t = useTranslations();
  const locale = useLocale();
  const date = useDate();
  const n = useNumber();
  const router = useRouter();
  const plain = useNextRouter();
  const path = usePathname();
  const query = useSearchParams();
  const map = query.get("map") ?? "world";
  const now = new Date().toISOString().slice(0, 7);
  const month = query.get("month") ?? now;
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    api<ArchiveDay[]>(`/archive?map=${map}&month=${month}-01`).then(setDays, (e: ApiError) =>
      setError(e.code),
    );
  }, [map, month]);

  const show = (next: { map?: string; month?: string }) =>
    router.replace(`${path}?map=${next.map ?? map}&month=${next.month ?? month}`);
  const random = async () => {
    try {
      const { day } = await api<{ day: string }>(`/archive/random?map=${map}`);
      plain.push(`/${locale}/archive/${map}/${day}`);
    } catch (e) {
      setError((e as ApiError).code);
    }
  };

  const starts = WEEK_STARTS[locale] ?? 1;
  const blanks = (weekday(`${month}-01`) - starts + 7) % 7;
  const known = new Map(days?.map((d) => [d.day, d]));
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0));
  const all = Array.from(
    { length: length.getUTCDate() },
    (_, i): string => `${month}-${pad(i + 1)}`,
  );

  return (
    <div className="page space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-bold text-2xl">{t("nav.archive")}</h1>
        <MapSelect value={map} onChange={(id) => show({ map: id })} />
      </div>
      <p className="text-soft">{t("archive.note")}</p>
      <button type="button" className="btn-main" onClick={random}>
        {t("archive.random")}
      </button>
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      <section className="card" aria-labelledby="month">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            className="btn"
            aria-label={t("archive.earlier")}
            disabled={month <= "2026-12"}
            onClick={() => show({ month: shiftMonth(month, -1) })}
          >
            <span className="rtl:-scale-x-100">←</span>
          </button>
          <h2 id="month" className="font-bold text-lg" aria-live="polite">
            {date(`${month}-01`, { month: "long", year: "numeric" })}
          </h2>
          <button
            type="button"
            className="btn"
            aria-label={t("archive.later")}
            disabled={month >= now}
            onClick={() => show({ month: shiftMonth(month, 1) })}
          >
            <span className="rtl:-scale-x-100">→</span>
          </button>
        </div>
        <ul className="grid grid-cols-7 gap-1" data-testid="calendar">
          {Array.from({ length: 7 }, (_, i) => {
            // 2026-11-01 was a Sunday.
            const day = `2026-11-${pad(1 + ((starts + i) % 7))}`;
            return (
              <li key={day} aria-hidden className="truncate py-1 text-center text-soft text-xs">
                {date(day, { weekday: "short" })}
              </li>
            );
          })}
          {Array.from({ length: blanks }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: blanks have nothing else to go by
            <li key={`blank-${i}`} aria-hidden />
          ))}
          {all.map((day) => {
            const found = known.get(day);
            const number = date(day, { day: "numeric" });
            if (!found) {
              return (
                <li key={day} className="grid min-h-14 place-items-center text-loose" aria-hidden>
                  {number}
                </li>
              );
            }
            const result = found.result;
            const text =
              result === null
                ? t("archive.unplayed")
                : /^\d/.test(result)
                  ? n(Number(result), true)
                  : t(`archive.${result}`);
            return (
              <li key={day}>
                <Link
                  href={`/archive/${map}/${day}`}
                  aria-label={`${date(day, { day: "numeric", month: "long" })}: ${text}`}
                  data-result={result ?? "none"}
                  className="grid min-h-14 content-center justify-items-center rounded-lg border border-line leading-tight hover:border-brand data-[result=failed]:border-bad data-[result=none]:border-dashed data-[result=perfect]:bg-tint"
                >
                  <span className="font-semibold">{number}</span>
                  <span aria-hidden className="font-bold text-sm">
                    {result === null ? " " : (SIGNS[result] ?? n(Number(result), true))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-soft">{t("archive.legend")}</p>
      </section>
    </div>
  );
}

const SIGNS: Record<string, string> = { perfect: "★", failed: "✕", playing: "…" };
