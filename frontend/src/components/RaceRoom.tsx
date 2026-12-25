"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/routing";
import { type ApiError, api } from "@/lib/api";
import { count } from "@/lib/counting";
import { useMaps } from "@/lib/maps";
import { useMe } from "@/lib/me";
import { useClock, useNumber } from "@/lib/numbers";
import { usePlaces } from "@/lib/places";
import { siteUrl } from "@/lib/site";
import type { Racer, RoomSettings, Room as RoomState } from "@/lib/types";
import { useGame } from "@/lib/useGame";
import { type LiveRoom, useRoom } from "@/lib/useRoom";
import { withAddress } from "@/lib/withAddress";
import { Flag } from "./CountryTag";
import { Board, MarkBadge } from "./GameScreen";
import { ProfileForm } from "./ProfileForm";
import { RoomFields } from "./RaceStart";
import { ShareButtons } from "./ShareButtons";

/** A room for live races, from the lobby to the rematch (R-36, R-37). */
export const RaceRoom = withAddress(({ code }: { code: string }) => (
  <Room code={code.toUpperCase()} />
));

function Room({ code }: { code: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { room, lost, missing, update, reconnect } = useRoom(code);
  const [error, setError] = useState("");
  useEffect(() => count("open_race"), []);

  const act = async (path: string, body?: unknown, method = "POST") => {
    setError("");
    try {
      update(await api<RoomState>(`/rooms/${code}${path}`, body, method));
      return true;
    } catch (e) {
      setError((e as ApiError).code);
      return false;
    }
  };
  const leave = async () => {
    await api(`/rooms/${code}/seat`, undefined, "DELETE").catch(() => {});
    router.push("/race");
  };

  if (missing) {
    return (
      <div className="page space-y-4">
        <p role="alert" className="card font-semibold">
          {t("errors.no_room")}
        </p>
        <Link href="/race" className="btn">
          {t("nav.race")}
        </Link>
      </div>
    );
  }
  if (!room) return <p className="page text-soft">{t("game.loading")}</p>;

  const seated = room.you !== null;
  const me = room.players.find((p) => p.number === room.you);
  const between = room.phase === "lobby" || room.phase === "over";
  const start = seated && between && (
    <StartButton room={room} onStart={() => act("/race", undefined)} />
  );
  return (
    <>
      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-4 empty:hidden">
        {lost && (
          <p role="status" className="rounded-lg bg-tint px-3 py-2 font-semibold">
            {t("race.lost")}
          </p>
        )}
        {error && (
          <p role="alert" className="font-semibold text-bad">
            {t(`errors.${error}`)}
          </p>
        )}
      </div>
      {!seated ? (
        <Welcome
          room={room}
          onJoin={async () => {
            // The connection has to start again, now that we are somebody.
            if (await act("/seat")) reconnect();
          }}
        />
      ) : room.phase === "countdown" ? (
        <CountIn room={room} />
      ) : me?.racing ? (
        <MyRace key={room.race} room={room}>
          {start}
        </MyRace>
      ) : (
        room.phase !== "lobby" && (
          <div className="page space-y-4">
            <Standing room={room} />
            {room.phase === "racing" && <p className="text-soft">{t("race.next")}</p>}
            {start}
          </div>
        )
      )}
      {seated && between && (
        <Lobby
          room={room}
          onSave={(settings) => act("", settings, "PUT")}
          start={room.phase === "lobby" && start}
        />
      )}
      {seated && room.phase !== "countdown" && (
        <div className="page pt-0">
          <button type="button" className="btn" onClick={leave}>
            {t("race.leave")}
          </button>
        </div>
      )}
    </>
  );
}

/** What someone sees when they open the link. */
function Welcome({ room, onJoin }: { room: LiveRoom; onJoin: () => void }) {
  const t = useTranslations();
  const [me, setMe] = useMe();
  return (
    <div className="page space-y-4">
      <h1 className="font-bold text-2xl">{t("nav.race")}</h1>
      <p>{t("race.intro")}</p>
      {(room.phase === "racing" || room.phase === "countdown") && (
        <p className="font-semibold">{t("race.next")}</p>
      )}
      <section className="card space-y-3">
        <SettingsLine settings={room.settings} />
        {me &&
          (me.nickname ? (
            <button type="button" className="btn-main" onClick={onJoin}>
              {t("race.join")}
            </button>
          ) : (
            <ProfileForm
              me={me}
              label={t("race.join")}
              onSaved={(saved) => {
                setMe(saved);
                onJoin();
              }}
            />
          ))}
      </section>
      <People room={room} />
    </div>
  );
}

function Lobby({
  room,
  onSave,
  start,
}: {
  room: LiveRoom;
  onSave: (settings: RoomSettings) => Promise<boolean>;
  start: ReactNode;
}) {
  const t = useTranslations();
  const [draft, setDraft] = useState<RoomSettings | null>(null);
  const link = `${siteUrl()}/race/${room.code}`;
  return (
    <div className="page space-y-4">
      {room.phase === "lobby" && <h1 className="font-bold text-2xl">{t("nav.race")}</h1>}
      <section className="card space-y-3" aria-labelledby="invite">
        <h2 id="invite" className="font-semibold">
          {t("race.code")}
        </h2>
        <p dir="ltr" className="text-center font-bold text-4xl tracking-[0.3em]" data-testid="room">
          {room.code}
        </p>
        <ShareButtons
          text={`${t("race.invite")}\n${link}`}
          main={room.players.length < 2}
          label={t("race.copy")}
        />
      </section>
      {/* Above the list, so it doesn't move away from a finger when someone joins. */}
      {start}
      <People room={room} />
      <section className="card space-y-3" aria-labelledby="room-settings">
        <h2 id="room-settings" className="font-semibold">
          {t("race.settings")}
        </h2>
        <SettingsLine settings={room.settings} />
        {room.host === room.you && !draft && (
          <button type="button" className="btn" onClick={() => setDraft(room.settings)}>
            {t("race.change")}
          </button>
        )}
      </section>
      {draft && room.host === room.you && (
        <div className="space-y-3">
          <RoomFields value={draft} onChange={setDraft} />
          <button
            type="button"
            className="btn-main"
            onClick={async () => {
              if (await onSave(draft)) setDraft(null);
            }}
          >
            {t("profile.save")}
          </button>
        </div>
      )}
    </div>
  );
}

function SettingsLine({ settings }: { settings: RoomSettings }) {
  const t = useTranslations();
  const map = useMaps().find((m) => m.id === settings.map)?.name ?? "";
  const parts = [
    settings.continent ? `${map}: ${t(`continents.${settings.continent}`)}` : map,
    `${t("practice.extra")}: ${t(`practice.${settings.extra}`)}`,
    settings.hard ? t("settings.level.hard") : "",
    t(settings.hints ? "race.withHints" : "race.noHints"),
  ];
  return <p data-testid="settings">{parts.filter(Boolean).join(" · ")}</p>;
}

function StartButton({ room, onStart }: { room: LiveRoom; onStart: () => void }) {
  const t = useTranslations("race");
  const host = room.players.find((p) => p.number === room.host);
  const enough = room.players.filter((p) => p.online).length >= 2;
  if (room.host !== room.you) {
    return <p className="font-semibold">{host && t("waiting", { name: host.nickname })}</p>;
  }
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="btn-main w-full text-lg sm:w-auto"
        disabled={!enough}
        onClick={onStart}
      >
        {t(room.race ? "rematch" : "start")}
      </button>
      {!enough && <p className="text-soft">{t("needTwo")}</p>}
    </div>
  );
}

function People({ room }: { room: LiveRoom }) {
  const t = useTranslations("race");
  const n = useNumber();
  return (
    <section aria-labelledby="people">
      <h2 id="people" className="mb-2 font-semibold">
        {t("players", { count: n(room.players.length) })}
      </h2>
      <ul className="grid gap-1.5" data-testid="people">
        {room.players.map((p) => (
          <li key={p.number} className="card flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <Name player={p} room={room} />
            <span className="ms-auto flex gap-3 text-soft">
              {p.wins > 0 && <span>{t("wins", { count: n(p.wins) })}</span>}
              {p.number === room.host && <span>{t("host")}</span>}
              {!p.online && <span>{t("away")}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Name({ player, room }: { player: Racer; room: LiveRoom }) {
  const t = useTranslations("race");
  return (
    <span className="flex items-center gap-2">
      <Flag country={player.country} />
      <bdi className="font-semibold">{player.nickname}</bdi>
      {player.number === room.you && <span className="text-soft">({t("you")})</span>}
    </span>
  );
}

/** Milliseconds left of a time that was given when the room was last heard from. */
function useLeft(room: LiveRoom, left: number | null, every: number): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return Math.max(0, (left ?? 0) - Math.max(0, now - room.at));
}

function CountIn({ room }: { room: LiveRoom }) {
  const t = useTranslations("race");
  const n = useNumber();
  const seconds = Math.ceil(useLeft(room, room.starts_in, 50) / 1000);
  return (
    <div className="page grid place-items-center gap-4 py-16 text-center">
      <h1 className="font-bold text-2xl">{t("ready")}</h1>
      <p role="timer" aria-live="assertive" className="font-bold text-8xl text-brand">
        {n(Math.max(1, seconds))}
      </p>
      <p className="text-soft">{t("same")}</p>
    </div>
  );
}

/** My own game, on the same screen as every other mode, with the others beside it. */
function MyRace({ room, children }: { room: LiveRoom; children: ReactNode }) {
  const handle = useGame({ mode: "race" }, `/rooms/${room.code}/game`);
  const { game, reopen } = handle;
  // The server ends a race when time is up. Fetch how my game ended.
  const stale = room.phase === "over" && game?.status === "playing";
  useEffect(() => {
    if (stale) reopen();
  }, [stale, reopen]);
  return (
    <Board
      handle={handle}
      hints={room.settings.hints}
      aside={
        <>
          <Standing room={room} mine />
          {children}
        </>
      }
    />
  );
}

/** Everyone in the race: marks only while it runs, and whole routes once it is over. */
function Standing({ room, mine }: { room: LiveRoom; mine?: boolean }) {
  const t = useTranslations();
  const n = useNumber();
  const clock = useClock();
  const left = useLeft(room, room.ends_in, 250);
  const over = room.phase === "over";
  const places = usePlaces(room.answer?.map ?? "world");
  const nameOf = (id: string) => places?.get(id)?.name ?? "…";
  const racers = room.players
    .filter((p) => p.racing)
    .sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || a.number - b.number);
  const winner = racers.find((p) => p.place === 1);
  return (
    <section className="card space-y-3" aria-labelledby="race" data-testid="race">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="race" className="font-bold text-lg">
          {t(over ? "race.results" : "race.everyone")}
        </h2>
        {!over && (
          <p className="text-soft">
            {t("race.left")} <strong data-testid="left">{clock(Math.ceil(left / 1000))}</strong>
          </p>
        )}
      </div>
      <p role="status" className="font-semibold empty:hidden">
        {winner && t("race.first", { name: winner.nickname })}
      </p>
      <ol className="space-y-2" data-testid="racers">
        {racers.map((p) => (
          <li key={p.number} className="border-line border-t pt-2 first:border-0 first:pt-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="w-5 font-bold">{p.place ? n(p.place) : ""}</span>
              <Name player={p} room={room} />
              <span className="ms-auto text-soft">
                {p.place
                  ? clock(p.seconds ?? 0)
                  : p.status === "lost"
                    ? t("race.out")
                    : p.online
                      ? ""
                      : t("race.away")}
                {p.hints > 0 && ` 💡${n(p.hints)}`}
              </span>
            </div>
            <div className="ms-8 mt-1 flex flex-wrap items-center gap-1">
              <span className="sr-only">{t("race.guesses", { count: n(p.marks.length) })}</span>
              {p.marks.map((mark, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: marks only ever get added
                <span key={i} className="flex items-center gap-1">
                  <MarkBadge mark={mark} small />
                  {p.route?.[i] && <span className="me-2">{nameOf(p.route[i])}</span>}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {room.answer && !mine && (
        <p>
          {t("result.shortest")}:{" "}
          <strong>
            {[room.answer.start, ...room.answer.path, room.answer.end]
              .map(nameOf)
              .join(t("list.comma"))}
          </strong>
        </p>
      )}
    </section>
  );
}
