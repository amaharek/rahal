"""Live races between friends (R-36, R-37).

A race is a set of ordinary games on one route, so guesses are scored and kept like any other.
Everything about a room is in the database: nothing is lost when a phone or this server restarts.
app/live.py tells players about changes.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from sqlalchemy import select, text

from rahal_engine import Game as Play

from . import games
from .codes import new_code
from .db import Db
from .errors import problem
from .models import Game, Player, Room, Seat, now
from .profiles import need_nickname
from .ranking import game_seconds
from .schemas import GameOut, NewGame, RaceAnswer, Racer, RoomOut, RoomSettings

FEWEST, MOST = 2, 8
COUNTDOWN = timedelta(seconds=3)
LENGTH = timedelta(minutes=5)
# A connected player is seen every few seconds. After this long, they count as dropped...
SILENT = timedelta(seconds=15)
# ...and they have this long to come back (R-37).
RETURN = timedelta(seconds=60)
ROOM_LIFE = timedelta(days=1)

Phase = Literal["lobby", "countdown", "racing", "over"]


@dataclass
class Table:
    """A room with everyone in it and the games of its latest race."""

    room: Room
    seats: list[tuple[Seat, Player]]
    games: dict[uuid.UUID, Game]

    def phase(self, at: datetime) -> Phase:
        room = self.room
        if room.starts_at is None or room.ends_at is None:
            return "lobby"
        if at < room.starts_at:
            return "countdown"
        playing = any(g.status == "playing" for g in self.games.values())
        return "racing" if playing and at < room.ends_at else "over"

    def host(self, at: datetime) -> Seat | None:
        """The room's host or, while they are away, whoever has been here longest."""
        here = [s for s, _ in self.seats if not gone(s, at)]
        here.sort(key=lambda s: (not online(s, at), s.player_id != self.room.host_id, s.number))
        return here[0] if here else None

    def next_change(self, at: datetime) -> float:
        """Seconds until this room changes without anyone doing anything."""
        times = [self.room.starts_at, self.room.ends_at]
        times += [s.seen_at + wait for s, _ in self.seats for wait in (SILENT, SILENT + RETURN)]
        ahead = [(t - at).total_seconds() for t in times if t and t > at]
        return min([*ahead, 30.0]) + 0.01


def online(seat: Seat, at: datetime) -> bool:
    return not seat.left and at < seat.seen_at + SILENT


def gone(seat: Seat, at: datetime) -> bool:
    return seat.left or at >= seat.seen_at + SILENT + RETURN


async def changed(db: Db, code: str) -> None:
    """Tells every server process about it as soon as this transaction is saved."""
    await db.execute(text("select pg_notify('rooms', :code)"), {"code": code})


async def find(db: Db, code: str, lock: bool = False) -> Room:
    room = await db.get(Room, code.upper(), with_for_update=lock, populate_existing=lock)
    if room is None or room.created_at + ROOM_LIFE < now():
        raise problem(404, "no_room")
    return room


async def look(db: Db, room: Room) -> Table:
    """The room as it is now, after ending what has run out of time."""
    table = await _load(db, room)
    at = now()
    if _unsettled(table, at):
        # Two servers may get here at once. The lock lets one through, and the other looks again.
        room = await find(db, room.code, lock=True)
        table = await _load(db, room, lock=True)
        _settle(table, at)
        await db.flush()
    return table


async def _load(db: Db, room: Room, lock: bool = False) -> Table:
    seats = (
        select(Seat, Player)
        .join(Player, Player.id == Seat.player_id)
        .where(Seat.room == room.code)
        .order_by(Seat.number)
        .execution_options(populate_existing=True)
    )
    played = (
        select(Game)
        .where(Game.room == room.code, Game.race == room.race)
        .order_by(Game.id)
        .execution_options(populate_existing=True)
    )
    return Table(
        room,
        [(s, p) for s, p in await db.execute(seats)],
        {g.player_id: g for g in await db.scalars(played.with_for_update() if lock else played)}
        if room.race
        else {},
    )


def _to_close(table: Table, at: datetime) -> list[Game]:
    late = table.room.ends_at is not None and at >= table.room.ends_at
    away = {s.player_id for s, _ in table.seats if gone(s, at)}
    return [
        g for g in table.games.values() if g.status == "playing" and (late or g.player_id in away)
    ]


def _unsettled(table: Table, at: datetime) -> bool:
    room = table.room
    return bool(_to_close(table, at)) or (room.scored < room.race and table.phase(at) == "over")


def _settle(table: Table, at: datetime) -> None:
    room = table.room
    for game in _to_close(table, at):
        games.give_up(game, max(game.started_at, min(at, room.ends_at or at)))
    if room.scored < room.race and table.phase(at) == "over":
        room.scored = room.race
        if first := next(iter(_winners(table)), None):
            for seat, _ in table.seats:
                seat.wins += seat.player_id == first.player_id


def _winners(table: Table) -> list[Game]:
    """Everyone who connected the countries, first one first."""
    won = [g for g in table.games.values() if g.status == "won" and g.finished_at]
    return sorted(won, key=lambda g: (g.finished_at, g.id))


async def create(db: Db, player: Player, asked: RoomSettings) -> Room:
    need_nickname(player)
    room = Room(code=new_code(6), host_id=player.id)
    _apply(room, asked)
    db.add(room)
    await db.flush()
    db.add(Seat(room=room.code, player_id=player.id, number=1))
    await db.flush()
    return room


def _apply(room: Room, asked: RoomSettings) -> None:
    pack = games.get_pack(asked.map)
    room.map_id = pack.id
    room.continent = asked.continent if pack.kind == "world" else None
    room.extra, room.hard, room.hints = asked.extra, asked.hard, asked.hints


async def _as_host(db: Db, code: str, player: Player) -> Table:
    """The room, locked, for something only its host may do, and not during a race."""
    table = await look(db, await find(db, code, lock=True))
    at = now()
    host = table.host(at)
    if host is None or host.player_id != player.id:
        raise problem(403, "not_host")
    if table.phase(at) in ("countdown", "racing"):
        raise problem(409, "race_on")
    return table


async def change(db: Db, code: str, player: Player, asked: RoomSettings) -> Room:
    room = (await _as_host(db, code, player)).room
    _apply(room, asked)
    await changed(db, room.code)
    return room


async def join(db: Db, code: str, player: Player) -> Room:
    need_nickname(player)
    room = await find(db, code, lock=True)
    table = await look(db, room)
    at = now()
    seat = next((s for s, _ in table.seats if s.player_id == player.id), None)
    taken = sum(not gone(s, at) for s, _ in table.seats)
    if (seat is None or gone(seat, at)) and taken >= MOST:
        raise problem(409, "room_full")
    if seat is None:
        number = max((s.number for s, _ in table.seats), default=0) + 1
        db.add(Seat(room=room.code, player_id=player.id, number=number))
    else:
        seat.left, seat.seen_at = False, at
    await db.flush()
    await changed(db, room.code)
    return room


async def leave(db: Db, code: str, player: Player) -> None:
    room = await find(db, code, lock=True)
    seat = await db.get(Seat, (room.code, player.id))
    if seat is None:
        return
    seat.left = True
    if room.host_id == player.id:
        table = await _load(db, room)
        if host := table.host(now()):
            room.host_id = host.player_id
    await db.flush()
    await changed(db, room.code)


async def start(db: Db, code: str, player: Player) -> Room:
    """Everyone in the room gets the same route, and nobody sees it before the countdown ends."""
    table = await _as_host(db, code, player)
    room, at = table.room, now()
    if sum(online(s, at) for s, _ in table.seats) < FEWEST:
        raise problem(409, "too_few_players")
    asked = NewGame.model_validate(
        {"mode": "practice", "map": room.map_id, "continent": room.continent}
    )
    route = games.practice_route(games.get_pack(room.map_id), asked)
    play = Play.start(
        route, extra=0 if room.extra == "none" else None, unlimited=room.extra == "unlimited"
    )
    room.race += 1
    room.starts_at = at + COUNTDOWN
    room.ends_at = room.starts_at + LENGTH
    for seat, _ in table.seats:
        if gone(seat, at):
            continue
        db.add(
            Game(
                player_id=seat.player_id,
                mode="race",
                map_id=room.map_id,
                room=room.code,
                race=room.race,
                start=route.start,
                end=route.end,
                blocked=sorted(route.blocked),
                limit=play.limit,
                lang="",
                hard=room.hard,
                started_at=room.starts_at,
            )
        )
    await db.flush()
    await changed(db, room.code)
    return room


async def my_game(db: Db, code: str, player: Player) -> GameOut:
    """A racer's own game, as soon as the race has begun."""
    table = await look(db, await find(db, code))
    game = table.games.get(player.id)
    if game is None:
        raise problem(404, "no_game")
    if table.phase(now()) == "countdown":
        raise problem(409, "not_started")
    return games.view(game)


async def check(db: Db, game: Game, at: datetime, hint: bool = False) -> None:
    """Refuses what comes too early or too late, and hints where the host turned them off."""
    room = await db.get_one(Room, game.room)
    if at < game.started_at:
        raise problem(409, "not_started")
    if game.status == "playing" and room.race == game.race and room.ends_at and at >= room.ends_at:
        raise problem(409, "time_up")
    if hint and not room.hints:
        raise problem(403, "no_hints")


def view(table: Table, you: uuid.UUID | None) -> RoomOut:
    room, at = table.room, now()
    phase = table.phase(at)
    over = phase == "over"
    places = {g.player_id: i for i, g in enumerate(_winners(table), 1)}
    players, mine = [], None
    for seat, player in table.seats:
        game = table.games.get(player.id)
        # Someone who left stays on the end screen of the race they were in.
        if gone(seat, at) and game is None:
            continue
        if player.id == you and not gone(seat, at):
            mine = seat.number
        done = game is not None and game.status != "playing"
        players.append(
            Racer(
                number=seat.number,
                nickname=player.nickname or "",
                country=player.country or "",
                online=online(seat, at),
                wins=seat.wins,
                racing=game is not None,
                marks=[g["mark"] for g in game.guesses] if game else [],
                status=game.status if game else None,
                place=places.get(player.id),
                seconds=game_seconds(game) if game and done else None,
                hints=game.hints if game else 0,
                route=[g["unit"] for g in game.guesses] if game and over else None,
            )
        )
    host = table.host(at)
    return RoomOut(
        code=room.code,
        settings=RoomSettings.model_validate(
            {
                "map": room.map_id,
                "continent": room.continent,
                "extra": room.extra,
                "hard": room.hard,
                "hints": room.hints,
            }
        ),
        race=room.race,
        phase=phase,
        starts_in=_left(room.starts_at, at) if phase == "countdown" else None,
        ends_in=_left(room.ends_at, at) if phase in ("countdown", "racing") else None,
        host=host.number if host else None,
        you=mine,
        players=players,
        answer=_answer(table) if over else None,
    )


def _left(until: datetime | None, at: datetime) -> int | None:
    return max(0, round((until - at).total_seconds() * 1000)) if until else None


def _answer(table: Table) -> RaceAnswer | None:
    game = next(iter(table.games.values()), None)
    if game is None:
        return None
    path = games.load(game).route.best_path(frozenset())
    return RaceAnswer(map=game.map_id, start=game.start, end=game.end, path=path)
