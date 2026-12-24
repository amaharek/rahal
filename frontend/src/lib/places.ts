"use client";

import type { MultiPolygon } from "geojson";
import { useLocale } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { apiOnce } from "./api";
import type { Place } from "./types";

/** Every place on a map, with names in the player's language. */
export function usePlaces(map: string): Map<string, Place> | null {
  const locale = useLocale();
  const [places, setPlaces] = useState<Place[] | null>(null);
  useEffect(() => {
    let current = true;
    apiOnce<Place[]>(`/maps/${map}/names?lang=${locale}`).then(
      (found) => current && setPlaces(found),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [map, locale]);
  return useMemo(() => places && new Map(places.map((p) => [p.id, p])), [places]);
}

/** Outlines for the places on screen. Each is fetched once, when it is first needed. */
export function useShapes(map: string, ids: string[]): Record<string, MultiPolygon> {
  const [shapes, setShapes] = useState<Record<string, MultiPolygon>>({});
  const wanted = ids.join(",");
  useEffect(() => {
    let current = true;
    for (const id of wanted.split(",").filter(Boolean)) {
      apiOnce<MultiPolygon>(`/maps/${map}/shapes/${id}`).then(
        (shape) => current && setShapes((all) => (all[id] ? all : { ...all, [id]: shape })),
        () => {},
      );
    }
    return () => {
      current = false;
    };
  }, [map, wanted]);
  return shapes;
}
