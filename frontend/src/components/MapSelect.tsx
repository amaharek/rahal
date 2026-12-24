"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { apiOnce } from "@/lib/api";

export type MapInfo = { id: string; kind: string; country: string | null; size: number };

export function useMaps(): MapInfo[] {
  const [maps, setMaps] = useState<MapInfo[]>([]);
  useEffect(() => {
    apiOnce<MapInfo[]>("/maps").then(setMaps, () => {});
  }, []);
  return maps;
}

export function MapSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const t = useTranslations("maps");
  const maps = useMaps();
  // The world comes first; the rest follow in the reader's own alphabet.
  const others = maps
    .filter((m) => m.id !== "world")
    .sort((a, b) => t(a.id).localeCompare(t(b.id)));
  return (
    <label className="flex items-center gap-2 font-semibold">
      {t("label")}
      <select className="field w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="world">{t("world")}</option>
        {others.map((m) => (
          <option key={m.id} value={m.id}>
            {t(m.id)}
          </option>
        ))}
      </select>
    </label>
  );
}
