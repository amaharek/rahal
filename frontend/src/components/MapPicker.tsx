"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/routing";
import { type MapInfo, useMaps } from "@/lib/maps";
import { useNumber } from "@/lib/numbers";
import { setPref, usePref } from "@/lib/prefs";
import { simplify } from "@/lib/search";

/** Every map, grouped, with search and pins (R-23). */
export function MapPicker() {
  const t = useTranslations();
  const n = useNumber();
  const maps = useMaps();
  const [text, setText] = useState("");
  const pins = (usePref("pins") ?? "").split(",").filter(Boolean);
  const wanted = simplify(text);
  const found = maps.filter((m) => [m.name, m.en].some((x) => simplify(x).includes(wanted)));
  const groups = new Map<string, MapInfo[]>();
  const add = (name: string, map: MapInfo) => groups.set(name, [...(groups.get(name) ?? []), map]);
  for (const m of found) if (pins.includes(m.id)) add(t("maps.pinned"), m);
  for (const m of found) if (!pins.includes(m.id)) add(m.group ?? t("maps.everywhere"), m);
  const toggle = (id: string) =>
    setPref("pins", (pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]).join(","));

  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("nav.maps")}</h1>
      <p className="text-soft">{t("maps.note")}</p>
      <input
        type="search"
        className="field"
        aria-label={t("maps.search")}
        placeholder={t("maps.search")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {maps.length > 0 && !found.length && <p role="status">{t("maps.none")}</p>}
      {[...groups].map(([name, list]) => (
        <section key={name}>
          <h2 className="mb-2 font-bold text-lg">{name}</h2>
          <ul className="grid gap-2">
            {list.map((m) => {
              const pinned = pins.includes(m.id);
              return (
                <li key={m.id} className="card flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-36 flex-1">
                    <span className="font-bold text-lg">{m.name}</span>
                    <span className="block text-sm text-soft">
                      {t("maps.size", { count: n(m.size) })}
                    </span>
                  </div>
                  <Link href={m.id === "world" ? "/" : `/play/${m.id}`} className="btn-main">
                    {t("maps.play")}
                    <span className="sr-only">: {m.name}</span>
                  </Link>
                  <Link href={`/archive?map=${m.id}`} className="btn">
                    {t("nav.archive")}
                    <span className="sr-only">: {m.name}</span>
                  </Link>
                  <button
                    type="button"
                    className="btn aria-pressed:bg-tint"
                    aria-pressed={pinned}
                    onClick={() => toggle(m.id)}
                  >
                    <span aria-hidden>{pinned ? "★" : "☆"}</span> {t("maps.pin")}
                    <span className="sr-only">: {m.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
