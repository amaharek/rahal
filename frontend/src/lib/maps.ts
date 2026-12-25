"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { apiOnce } from "./api";

/** A map as the API describes it. Its name and group come from the data, not from messages. */
export type MapInfo = {
  id: string;
  name: string;
  en: string;
  group: string | null;
  size: number;
};

/** Every map, the world first and the rest in the reader's own alphabet. */
export function useMaps(): MapInfo[] {
  const locale = useLocale();
  const [maps, setMaps] = useState<MapInfo[]>([]);
  useEffect(() => {
    const first = (m: MapInfo) => (m.id === "world" ? 0 : 1);
    apiOnce<MapInfo[]>(`/maps?lang=${locale}`).then(
      (all) =>
        setMaps(
          [...all].sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name, locale)),
        ),
      () => {},
    );
  }, [locale]);
  return maps;
}
