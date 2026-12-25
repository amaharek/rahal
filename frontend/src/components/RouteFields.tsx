"use client";

import { useTranslations } from "next-intl";
import type { GameRequest } from "@/lib/types";
import { Choice } from "./SettingsForm";

const CONTINENTS = ["africa", "asia", "europe", "north_america", "south_america"] as const;
const EXTRAS = ["default", "none", "unlimited"] as const;
export type Extra = NonNullable<GameRequest["extra"]>;

/** The choices that practice and races have in common. */
export function ContinentSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations();
  return (
    <label className="grid gap-1 font-semibold sm:col-span-2">
      {t("practice.continent")}
      <select
        className="field font-normal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{t("practice.anywhere")}</option>
        {CONTINENTS.map((c) => (
          <option key={c} value={c}>
            {t(`continents.${c}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ExtraChoice({
  value,
  onChange,
}: {
  value: Extra;
  onChange: (value: Extra) => void;
}) {
  const t = useTranslations("practice");
  return (
    <Choice
      title={t("extra")}
      note={t("extraNote")}
      options={EXTRAS.map((key) => ({ value: key, label: t(key) }))}
      value={value}
      onChange={onChange}
    />
  );
}

export function Tick({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="card flex items-center gap-3 font-semibold">
      <input
        type="checkbox"
        className="size-5 accent-brand"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
