"use client";

import { useTranslations } from "next-intl";
import { useMaps } from "@/lib/maps";

type Props = { value: string; onChange: (id: string) => void };

export function MapSelect({ value, onChange }: Props) {
  const t = useTranslations("maps");
  const maps = useMaps();
  return (
    <label className="flex items-center gap-2 font-semibold">
      {t("label")}
      <select className="field w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        {maps.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>
  );
}
