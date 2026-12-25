"use client";

import { useLocale, useTranslations } from "next-intl";
import { phone } from "@/lib/phone";
import { type Prefs, setPref, usePref } from "@/lib/prefs";

/** One question with a few answers. The choice is saved at once. */
export function Choice<T extends string>({
  title,
  note,
  options,
  value,
  onChange,
}: {
  title: string;
  note?: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="card">
      <legend className="float-start mb-2 w-full font-bold">{title}</legend>
      {note && <p className="clear-both mb-3 text-soft">{note}</p>}
      <div className="clear-both flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="btn cursor-pointer has-checked:border-brand has-checked:bg-brand has-checked:text-on-brand has-focus-visible:outline-3 has-focus-visible:outline-ends"
          >
            <input
              type="radio"
              className="sr-only"
              name={title}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Asked = "theme" | "digits" | "counting" | "level" | "projection" | "buzz" | "ages";

function PrefChoice<K extends Asked>({ name, values }: { name: K; values: Prefs[K][] }) {
  const translate = useTranslations("settings");
  const t = (key: string) => translate(`${name as string}.${key}`);
  return (
    <Choice
      title={t("title")}
      note={t("note")}
      options={values.map((value) => ({ value, label: t(value) }))}
      value={usePref(name)}
      onChange={(value) => setPref(name, value)}
    />
  );
}

export const CountingSetting = () => <PrefChoice name="counting" values={["yes", "no"]} />;

export function SettingsForm() {
  const t = useTranslations("settings");
  const locale = useLocale();
  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("title")}</h1>
      <PrefChoice name="level" values={["normal", "hard", "hidden"]} />
      <PrefChoice name="ages" values={["kids", "teens", "adults"]} />
      <PrefChoice name="projection" values={["even", "mercator"]} />
      <PrefChoice name="theme" values={["auto", "light", "dark", "contrast"]} />
      {phone && <PrefChoice name="buzz" values={["on", "off"]} />}
      {locale === "ar" && <PrefChoice name="digits" values={["auto", "arab", "latn"]} />}
      <CountingSetting />
    </div>
  );
}
