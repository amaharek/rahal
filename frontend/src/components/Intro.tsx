"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { setPref, usePref } from "@/lib/prefs";

/** The game in three lines, for someone who has never played. */
export function Intro() {
  const t = useTranslations("intro");
  if (usePref("introduced") !== false) return null;
  return (
    <section className="card space-y-2 bg-tint" aria-labelledby="intro">
      <h2 id="intro" className="font-bold">
        {t("title")}
      </h2>
      <ul className="list-disc space-y-1 ps-5">
        <li>{t("one")}</li>
        <li>{t("two")}</li>
        <li>{t("three")}</li>
      </ul>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" className="btn-main" onClick={() => setPref("introduced", true)}>
          {t("ok")}
        </button>
        <Link className="btn" href="/help">
          {t("more")}
        </Link>
      </div>
    </section>
  );
}
