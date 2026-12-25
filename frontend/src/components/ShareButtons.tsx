"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { count } from "@/lib/counting";
import { phone } from "@/lib/phone";

/** Copies text, and offers the phone's own share sheet where there is one. */
export function ShareButtons({
  text,
  main,
  label,
}: {
  text: string;
  main?: boolean;
  label?: string;
}) {
  const t = useTranslations("share");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(phone !== null || "share" in navigator), []);
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    count("share");
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={main ? "btn-main" : "btn"} onClick={copy}>
        {state === "copied" ? t("copied") : (label ?? t("copy"))}
      </button>
      {canShare && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            count("share");
            // Closing the share sheet counts as an error, and needs no message.
            if (phone) phone.use((n) => n.share(text));
            else navigator.share({ text }).catch(() => {});
          }}
        >
          {t("send")}
        </button>
      )}
      {state === "failed" && (
        <textarea readOnly className="field" aria-label={t("manual")} rows={5} value={text} />
      )}
      <span role="status" className="sr-only">
        {state === "copied" ? t("copied") : ""}
      </span>
    </div>
  );
}
