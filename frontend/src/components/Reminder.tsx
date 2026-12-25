"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { phone } from "@/lib/phone";
import { setPref, usePref } from "@/lib/prefs";
import { siteUrl } from "@/lib/site";

/** A daily nudge at the time the player chooses (R-13): a notification, or a calendar entry. */
export const Reminder = () => {
  const t = useTranslations("reminder");
  return (
    <details>
      <summary className="font-semibold">{t("title")}</summary>
      {phone ? <OnThePhone /> : <InTheCalendar />}
    </details>
  );
};

function Time({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations("reminder");
  return (
    <label className="grid gap-1">
      <span className="text-sm">{t("time")}</span>
      <input
        type="time"
        className="field"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </label>
  );
}

function InTheCalendar() {
  const t = useTranslations("reminder");
  const locale = useLocale();
  const [at, setAt] = useState("09:00");
  return (
    <>
      <p className="my-2 text-soft">{t("note")}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Time value={at} onChange={setAt} />
        <a
          className="btn"
          href={`/api/reminder.ics?lang=${locale}&at=${at}&url=${encodeURIComponent(siteUrl())}`}
          download="rahal.ics"
        >
          {t("add")}
        </a>
      </div>
    </>
  );
}

/** What the notification says, in the player's language. */
export function useReminderText() {
  const t = useTranslations();
  return { title: t("app.name"), body: t("reminder.ready"), channel: t("nav.daily") };
}

export function OnThePhone() {
  const t = useTranslations("reminder");
  const errors = useTranslations("errors");
  const text = useReminderText();
  const saved = usePref("reminder");
  const [draft, setDraft] = useState("");
  const [allowed, setAllowed] = useState(true);
  const [problem, setProblem] = useState("");
  const at = draft || saved || "09:00";
  const on = Boolean(saved) && allowed;

  // Permission can be taken away in the phone's settings at any time.
  useEffect(() => {
    phone?.use((n) => n.mayNotify()).then((may) => setAllowed(may !== false));
  }, []);

  const start = async (time: string) => {
    const granted = await phone?.use((n) => n.remind(time, text));
    setAllowed(granted === true);
    setProblem(granted ? "" : granted === false ? t("refused") : errors("unexpected"));
    if (granted) setPref("reminder", time);
  };
  const stop = async () => {
    await phone?.use((n) => n.stopReminding());
    setPref("reminder", "");
  };

  return (
    <>
      <p className="my-2 text-soft">{t("appNote")}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Time
          value={at}
          onChange={(time) => {
            setDraft(time);
            if (on) start(time);
          }}
        />
        <button
          type="button"
          className={on ? "btn" : "btn-main"}
          onClick={() => (on ? stop() : start(at))}
        >
          {on ? t("off") : t("on")}
        </button>
      </div>
      <p role="status" className="mt-2 font-semibold">
        {on ? t("isOn") : problem}
      </p>
    </>
  );
}
