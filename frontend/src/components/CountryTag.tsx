"use client";

import { usePlaces } from "@/lib/places";

/** A country's flag, with its name for those who can't see it or don't know it. */
export function Flag({ country }: { country: string }) {
  const place = usePlaces("world")?.get(country);
  if (!place?.flag) return null;
  return (
    // biome-ignore lint/performance/noImgElement: small vector files we serve
    <img
      src={`/flags/${place.flag}.svg`}
      alt={place.name}
      title={place.name}
      width={24}
      height={18}
      className="inline-block shrink-0 rounded-xs border border-line"
    />
  );
}

export function CountryTag({ country }: { country: string }) {
  const place = usePlaces("world")?.get(country);
  if (!place) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {/* biome-ignore lint/performance/noImgElement: small vector files we serve */}
      <img
        src={`/flags/${place.flag}.svg`}
        alt=""
        width={24}
        height={18}
        className="shrink-0 rounded-xs border border-line"
      />
      {place.name}
    </span>
  );
}
