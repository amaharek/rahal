"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useDate } from "@/lib/numbers";
import { usePlaces } from "@/lib/places";
import type { Me } from "@/lib/types";

type Props = {
  me: Me;
  /** Also joins the ranking, which needs an account. */
  ranked?: boolean;
  label: string;
  onSaved: (me: Me) => void;
};

/** A nickname and a flag. All that friends need to play together (R-35). */
export function ProfileForm({ me, ranked = false, label, onSaved }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const date = useDate();
  const places = usePlaces("world");
  const [nickname, setNickname] = useState(me.nickname ?? "");
  const [country, setCountry] = useState(me.country ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const countries = [...(places?.values() ?? [])]
    .filter((p) => p.country)
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSaved(await api<Me>("/profile", { nickname, country, ranked }, "PUT"));
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "unexpected");
    }
    setBusy(false);
  };

  return (
    <form className="space-y-3" onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid content-start gap-1 font-semibold">
          {t("profile.nickname")}
          <input
            className="field font-normal"
            dir="auto"
            maxLength={20}
            minLength={2}
            required
            autoComplete="nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
        </label>
        <label className="grid content-start gap-1 font-semibold">
          {t(ranked || me.ranked ? "profile.represent" : "profile.country")}
          <select
            className="field font-normal"
            required
            disabled={me.country_free_at !== null}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          >
            <option value="" disabled>
              {t("profile.choose")}
            </option>
            {countries.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {me.country_free_at && (
        <p className="text-sm text-soft">
          {t("profile.locked", {
            date: date(me.country_free_at.slice(0, 10), { dateStyle: "medium" }),
          })}
        </p>
      )}
      <p className="text-sm text-soft">{t("profile.note")}</p>
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      <button type="submit" className="btn-main" disabled={busy}>
        {label}
      </button>
    </form>
  );
}
