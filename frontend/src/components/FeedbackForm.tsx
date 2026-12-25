"use client";

import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { ApiError, api } from "@/lib/api";

export function FeedbackForm() {
  const t = useTranslations();
  const lang = useLocale();
  /** The question that has a mistake in it, when someone comes from one. */
  const about = useSearchParams().get("about");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState("busy");
    setError("");
    try {
      await api("/feedback", {
        message: form.get("message"),
        contact: form.get("contact") || null,
        lang,
      });
      setState("sent");
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "unexpected");
      setState("idle");
    }
  };

  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("feedback.title")}</h1>
      <p className="text-soft">{t("feedback.note")}</p>
      {state === "sent" ? (
        <p role="status" className="card font-semibold">
          {t("feedback.thanks")}
        </p>
      ) : (
        <form className="grid gap-4" onSubmit={send}>
          <label className="grid gap-1 font-semibold">
            {t("feedback.message")}
            <textarea
              name="message"
              required
              minLength={3}
              maxLength={4000}
              rows={6}
              defaultValue={about ? `${about}: ` : undefined}
              dir="auto"
              className="field font-normal"
            />
          </label>
          <label className="grid gap-1 font-semibold">
            {t("feedback.contact")}
            <input name="contact" maxLength={200} dir="auto" className="field font-normal" />
          </label>
          {error && (
            <p role="alert" className="font-semibold text-bad">
              {t(`errors.${error}`)}
            </p>
          )}
          <button type="submit" className="btn-main justify-self-start" disabled={state === "busy"}>
            {t("feedback.send")}
          </button>
        </form>
      )}
    </div>
  );
}
