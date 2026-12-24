"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

/** A daily entry for the player's own calendar, at the time they choose (R-13). */
export function Reminder() {
  const t = useTranslations("reminder");
  const locale = useLocale();
  const [at, setAt] = useState("09:00");
  const site = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <details>
      <summary className="font-semibold">{t("title")}</summary>
      <p className="my-2 text-soft">{t("note")}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1">
          <span className="text-sm">{t("time")}</span>
          <input
            type="time"
            className="field"
            value={at}
            onChange={(e) => e.target.value && setAt(e.target.value)}
          />
        </label>
        <a
          className="btn"
          href={`/api/reminder.ics?lang=${locale}&at=${at}&url=${encodeURIComponent(site)}`}
          download="rahal.ics"
        >
          {t("add")}
        </a>
      </div>
    </details>
  );
}
