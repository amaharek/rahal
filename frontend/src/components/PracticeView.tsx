"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { usePlaces } from "@/lib/places";
import { usePref } from "@/lib/prefs";
import type { GameRequest, Place } from "@/lib/types";
import { GameScreen } from "./GameScreen";
import { MapSelect } from "./MapSelect";
import { Choice } from "./SettingsForm";

const CONTINENTS = ["africa", "asia", "europe", "north_america", "south_america"] as const;
type Extra = NonNullable<GameRequest["extra"]>;

/** Unlimited games, set up any way the player likes (R-18). */
export function PracticeView() {
  const t = useTranslations();
  const [playing, setPlaying] = useState<GameRequest | null>(null);
  const [round, setRound] = useState(0);
  const [map, setMap] = useState("world");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [continent, setContinent] = useState("");
  const [avoid, setAvoid] = useState(["", ""]);
  const [extra, setExtra] = useState<Extra>("default");
  const [hardChosen, setHard] = useState<boolean | null>(null);
  const prefersHard = usePref("level") === "hard";
  const hard = hardChosen ?? prefersHard;
  const places = usePlaces(map);

  if (playing) {
    return (
      <>
        <GameScreen key={round} request={playing} onAgain={() => setRound((r) => r + 1)} />
        <div className="mx-auto max-w-6xl px-4 pb-6">
          <button type="button" className="btn" onClick={() => setPlaying(null)}>
            {t("practice.change")}
          </button>
        </div>
      </>
    );
  }

  const changeMap = (id: string) => {
    setMap(id);
    setStart("");
    setEnd("");
    setContinent("");
    setAvoid(["", ""]);
  };
  const inside = (p: Place) => p.endpoint && (!continent || p.continent === continent);
  const begin = (e: FormEvent) => {
    e.preventDefault();
    setPlaying({
      mode: "practice",
      map,
      extra,
      hard,
      start: start || undefined,
      end: end || undefined,
      continent: continent || undefined,
      blocked: avoid.filter(Boolean),
    });
  };

  return (
    <form className="page space-y-4" onSubmit={begin}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-bold text-2xl">{t("nav.practice")}</h1>
        <MapSelect value={map} onChange={changeMap} />
      </div>
      <p className="text-soft">{t("practice.note")}</p>
      <div className="card grid gap-4 sm:grid-cols-2">
        <PlaceSelect
          label={t("practice.start")}
          empty={t("practice.random")}
          places={places}
          keep={(p) => inside(p) && p.id !== end}
          value={start}
          onChange={setStart}
        />
        <PlaceSelect
          label={t("practice.end")}
          empty={t("practice.random")}
          places={places}
          keep={(p) => inside(p) && p.id !== start}
          value={end}
          onChange={setEnd}
        />
        {map === "world" && (
          <label className="grid gap-1 font-semibold sm:col-span-2">
            {t("practice.continent")}
            <select
              className="field font-normal"
              value={continent}
              onChange={(e) => {
                setContinent(e.target.value);
                setStart("");
                setEnd("");
              }}
            >
              <option value="">{t("practice.anywhere")}</option>
              {CONTINENTS.map((c) => (
                <option key={c} value={c}>
                  {t(`continents.${c}`)}
                </option>
              ))}
            </select>
          </label>
        )}
        {[0, 1].map((i) => (
          <PlaceSelect
            key={i}
            label={t(i === 0 ? "practice.avoid" : "practice.avoidToo")}
            empty={t("practice.nothing")}
            places={places}
            keep={(p) => p.id !== start && p.id !== end && p.id !== avoid[1 - i]}
            value={avoid[i] ?? ""}
            onChange={(id) => setAvoid(avoid.map((old, at) => (at === i ? id : old)))}
          />
        ))}
      </div>
      <Choice
        title={t("practice.extra")}
        note={t("practice.extraNote")}
        options={(["default", "none", "unlimited"] as const).map((value) => ({
          value,
          label: t(`practice.${value}`),
        }))}
        value={extra}
        onChange={setExtra}
      />
      <label className="card flex items-center gap-3 font-semibold">
        <input
          type="checkbox"
          className="size-5 accent-brand"
          checked={hard}
          onChange={(e) => setHard(e.target.checked)}
        />
        {t("settings.level.hard")}
      </label>
      <button type="submit" className="btn-main w-full sm:w-auto">
        {t("practice.begin")}
      </button>
    </form>
  );
}

function PlaceSelect({
  label,
  empty,
  places,
  keep,
  value,
  onChange,
}: {
  label: string;
  empty: string;
  places: Map<string, Place> | null;
  keep: (place: Place) => boolean;
  value: string;
  onChange: (id: string) => void;
}) {
  const locale = useLocale();
  const shown = [...(places?.values() ?? [])]
    .filter(keep)
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return (
    <label className="grid gap-1 font-semibold">
      {label}
      <select
        className="field font-normal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{empty}</option>
        {shown.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
