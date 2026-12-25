"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { useRouter } from "@/i18n/routing";
import { type ApiError, api } from "@/lib/api";
import { useMe } from "@/lib/me";
import type { Me, Room, RoomSettings } from "@/lib/types";
import { MapSelect } from "./MapSelect";
import { ProfileForm } from "./ProfileForm";
import { ContinentSelect, ExtraChoice, Tick } from "./RouteFields";

export const DEFAULTS: RoomSettings = {
  map: "world",
  continent: null,
  extra: "default",
  hard: false,
  hints: false,
};

/** Opens a private room, or finds one by its code (R-36). */
export function RaceStart() {
  const t = useTranslations();
  const router = useRouter();
  const [me, setMe] = useMe();
  const [settings, setSettings] = useState(DEFAULTS);
  const [naming, setNaming] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const create = async () => {
    setError("");
    try {
      router.push(`/race/${(await api<Room>("/rooms", settings)).code}`);
    } catch (e) {
      setError((e as ApiError).code);
    }
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    router.push(`/race/${encodeURIComponent(code.trim().toUpperCase())}`);
  };
  const named = (saved: Me) => {
    setMe(saved);
    create();
  };

  return (
    <div className="page space-y-5">
      <h1 className="font-bold text-2xl">{t("nav.race")}</h1>
      <p>{t("race.intro")}</p>
      <form className="card space-y-3" onSubmit={join}>
        <label className="grid gap-1 font-semibold">
          {t("race.haveCode")}
          <input
            className="field max-w-60 font-normal uppercase tracking-widest"
            dir="ltr"
            required
            minLength={6}
            maxLength={6}
            autoComplete="off"
            autoCapitalize="characters"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button type="submit" className="btn">
          {t("race.open")}
        </button>
      </form>
      <section className="space-y-3" aria-labelledby="create">
        <h2 id="create" className="font-bold text-lg">
          {t("race.create")}
        </h2>
        <RoomFields value={settings} onChange={setSettings} />
        {error && (
          <p role="alert" className="font-semibold text-bad">
            {t(`errors.${error}`)}
          </p>
        )}
        {me && naming ? (
          <div className="card">
            <ProfileForm me={me} label={t("race.createNow")} onSaved={named} />
          </div>
        ) : (
          <button
            type="button"
            className="btn-main w-full sm:w-auto"
            disabled={!me}
            onClick={() => (me?.nickname ? create() : setNaming(true))}
          >
            {t("race.createNow")}
          </button>
        )}
      </section>
    </div>
  );
}

export function RoomFields({
  value,
  onChange,
}: {
  value: RoomSettings;
  onChange: (value: RoomSettings) => void;
}) {
  const t = useTranslations();
  return (
    <div className="space-y-3">
      <div className="card grid gap-4">
        <MapSelect
          value={value.map}
          onChange={(map) => onChange({ ...value, map, continent: null })}
        />
        {value.map === "world" && (
          <ContinentSelect
            value={value.continent ?? ""}
            onChange={(id) => onChange({ ...value, continent: id || null })}
          />
        )}
      </div>
      <ExtraChoice value={value.extra} onChange={(extra) => onChange({ ...value, extra })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Tick
          label={t("settings.level.hard")}
          value={value.hard}
          onChange={(hard) => onChange({ ...value, hard })}
        />
        <Tick
          label={t("race.allowHints")}
          value={value.hints}
          onChange={(hints) => onChange({ ...value, hints })}
        />
      </div>
    </div>
  );
}
