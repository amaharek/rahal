"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Link } from "@/i18n/routing";
import { count } from "@/lib/counting";
import { setPref, usePref } from "@/lib/prefs";

/**
 * Asks once whether we may count usage. Nothing is counted before a yes. It waits until the first
 * game is over, so that nothing covers the guess box of someone who just arrived.
 */
export function CountingChoice() {
  const t = useTranslations("counting");
  const choice = usePref("counting");
  const played = usePref("played");
  useEffect(() => {
    if (choice === "yes") count("visit");
  }, [choice]);
  if (choice !== "ask" || !played) return null;
  return (
    <section
      aria-label={t("title")}
      className="sticky bottom-0 z-20 border-line border-t bg-card py-3 pr-[calc(1rem+var(--edge-right))] pl-[calc(1rem+var(--edge-left))]"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
        <p className="min-w-60 flex-1 text-sm">
          {t("ask")}{" "}
          <Link href="/privacy" className="underline">
            {t("more")}
          </Link>
        </p>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={() => setPref("counting", "no")}>
            {t("no")}
          </button>
          <button type="button" className="btn" onClick={() => setPref("counting", "yes")}>
            {t("yes")}
          </button>
        </div>
      </div>
    </section>
  );
}
