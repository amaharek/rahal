"""Playing games. The rules live in rahal_engine; this turns them into saved rows and answers."""

import random
import uuid
from dataclasses import asdict
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import Select, select
from sqlalchemy.dialects.postgresql import insert

from rahal_engine import Game as Play
from rahal_engine import (
    MapPack,
    Mark,
    Refusal,
    Route,
    daily_route,
    random_route,
    route_for,
    weekly_route,
)
from rahal_engine.rules import Guess

from .clock import GRACE, closes, day_number, week_number, week_of
from .config import settings
from .db import Db
from .errors import problem
from .initials import initial
from .models import Challenge, Game, PlannedRoute, Player, now
from .packs import packs
from .profiles import need_nickname
from .schemas import GameOut, GuessOut, HintsOut, NewGame, ResultOut, Rule

LANGS = ("ar", "ur", "fa", "en", "es", "tr", "fr", "id")


def get_pack(map_id: str) -> MapPack:
    if pack := packs().get(map_id):
        return pack
    raise problem(404, "no_map")


async def planned_route(
    db: Db, kind: str, pack: MapPack, day: date
) -> tuple[Route, dict[str, Any] | None]:
    """The saved route for a day, planned and saved now if this is the first time."""
    key = {"kind": kind, "map_id": pack.id, "day": day}
    row = await db.get(PlannedRoute, tuple(key.values()))
    if row is None:
        if kind == "weekly":
            route, special = weekly_route(pack, day)
            rule = asdict(special)
        else:
            route, rule = daily_route(pack, day, day_number(day)), None
        plan = {
            "start": route.start,
            "end": route.end,
            "blocked": sorted(route.blocked),
            "rule": rule,
        }
        await db.execute(insert(PlannedRoute).values(**key, **plan).on_conflict_do_nothing())
        row = await db.get_one(PlannedRoute, tuple(key.values()))
    return Route(pack, row.start, row.end, frozenset(row.blocked)), row.rule


async def open_game(db: Db, player: Player, asked: NewGame, moment: datetime) -> Game:
    """Starts a game, or returns the one this player already has for that day."""
    pack = get_pack(asked.map)
    today = moment.date()
    day: date | None = None
    rule: dict[str, Any] | None = None
    match asked.mode:
        case "daily":
            day = today
        case "weekly":
            if pack.kind != "world":
                raise problem(404, "no_map")
            day = week_of(today)
        case "challenge":
            return await _challenge_game(db, player, asked)
        case "archive":
            day = asked.day or today
            check_day(day, today)
            if game := await _daily(db, player, pack, day, moment):
                return game
    if day:
        route, rule = await planned_route(
            db, "weekly" if asked.mode == "weekly" else "daily", pack, day
        )
    elif asked.mode == "practice":
        route = practice_route(pack, asked)
    else:
        found = route_for(pack, asked.start or "", asked.end or "", asked.blocked)
        if found is None:
            raise problem(422, "no_route")
        route = found
    extra = 0 if asked.extra == "none" and asked.mode == "practice" else None
    unlimited = asked.extra == "unlimited" and asked.mode == "practice"
    values: dict[str, Any] = {
        "id": uuid.uuid4(),
        "player_id": player.id,
        "mode": asked.mode,
        "map_id": pack.id,
        "day": day,
        "start": route.start,
        "end": route.end,
        "blocked": sorted(route.blocked),
        "rule": rule,
        "limit": Play.start(route, extra=extra, unlimited=unlimited).limit,
        "lang": asked.lang,
        "hard": asked.hard,
    }
    if day is None:
        game = Game(**values)
        db.add(game)
        await db.flush()
        return game
    # Two tabs opening today's game at once must end up in the same game.
    await db.execute(insert(Game).values(**_defaults(values)).on_conflict_do_nothing())
    game = await _shared(db, player, asked.mode, pack, day)
    # Hard mode can still change until the first guess, never halfway through (R-25).
    if not game.guesses and not game.hints and game.hard != asked.hard:
        game.hard = asked.hard
    return game


async def _challenge_game(db: Db, player: Player, asked: NewGame) -> Game:
    """A friend's route, with the settings they chose. One try each."""
    need_nickname(player)
    challenge = await db.get(Challenge, (asked.challenge or "").upper())
    if challenge is None:
        raise problem(404, "no_challenge")
    values: dict[str, Any] = {
        "id": uuid.uuid4(),
        "player_id": player.id,
        "mode": "challenge",
        "map_id": challenge.map_id,
        "day": None,
        "challenge": challenge.code,
        "start": challenge.start,
        "end": challenge.end,
        "blocked": challenge.blocked,
        "limit": challenge.limit,
        "lang": asked.lang,
        "hard": challenge.hard,
    }
    await db.execute(insert(Game).values(**_defaults(values)).on_conflict_do_nothing())
    mine = select(Game).where(Game.player_id == player.id, Game.challenge == challenge.code)
    return (await db.scalars(mine)).one()


def practice_route(pack: MapPack, asked: NewGame) -> Route:
    if len(asked.blocked) > 2 or any(u not in pack.units for u in asked.blocked):
        raise problem(422, "no_route")
    if any(u is not None and u not in pack.units for u in (asked.start, asked.end)):
        raise problem(422, "no_route")
    route = random_route(
        pack, random.Random(), asked.start, asked.end, asked.continent, asked.blocked
    )
    if route is None:
        raise problem(422, "no_route")
    # The start and end stay out of the list: a continent may be closed around them.
    return Route(pack, route.start, route.end, route.blocked - {route.start, route.end})


def _shared_query(player: Player, mode: str, pack: MapPack, day: date) -> Select[Game]:
    return select(Game).where(
        Game.player_id == player.id, Game.mode == mode, Game.map_id == pack.id, Game.day == day
    )


async def _shared(db: Db, player: Player, mode: str, pack: MapPack, day: date) -> Game:
    return (await db.scalars(_shared_query(player, mode, pack, day))).one()


async def _daily(db: Db, player: Player, pack: MapPack, day: date, moment: datetime) -> Game | None:
    """The archive opens the daily game itself if this player already started it that day."""
    game = await db.scalar(_shared_query(player, "daily", pack, day))
    if game is not None:
        await close_if_late(db, game, moment)
    return game


async def close_if_late(db: Db, game: Game, moment: datetime) -> None:
    """A daily finished on a later day is an archive game: it can't repair a streak (R-15)."""
    if game.status != "playing" or game.day is None or game.mode not in ("daily", "weekly"):
        return
    if moment < closes(game.mode, game.day) + GRACE:
        return
    if game.mode == "weekly":
        game.mode, game.day = "practice", None
        return
    taken = select(Game.id).where(
        Game.player_id == game.player_id,
        Game.mode == "archive",
        Game.map_id == game.map_id,
        Game.day == game.day,
    )
    if await db.scalar(taken):
        raise problem(409, "finished")
    game.mode = "archive"
    await db.flush()


def _defaults(values: dict[str, Any]) -> dict[str, Any]:
    return {
        "guesses": [],
        "hints": 0,
        "status": "playing",
        "perfect": False,
        "started_at": now(),
        **values,
    }


async def own_game(db: Db, player: Player, game_id: uuid.UUID, lock: bool = False) -> Game:
    game = await db.get(Game, game_id, with_for_update=lock)
    if game is None or game.player_id != player.id:
        raise problem(404, "no_game")
    return game


async def game_to_play(db: Db, player: Player, game_id: uuid.UUID, moment: datetime) -> Game:
    """A player's own game, locked, for a guess or a hint."""
    game = await own_game(db, player, game_id, lock=True)
    await close_if_late(db, game, moment)
    return game


def load(game: Game) -> Play:
    route = Route(get_pack(game.map_id), game.start, game.end, frozenset(game.blocked))
    guesses = [Guess(g["unit"], Mark(g["mark"])) for g in game.guesses]
    return Play(route, game.limit, guesses)


def guess(game: Game, unit: str, at: datetime | None = None) -> Refusal | None:
    if game.status != "playing":
        return Refusal.FINISHED
    play = load(game)
    outcome = play.guess(unit)
    if isinstance(outcome, Refusal):
        return outcome
    game.guesses = [*game.guesses, {"unit": unit, "mark": outcome}]
    if play.won or play.lost:
        result = play.result
        game.status = "won" if result.won else "lost"
        game.perfect, game.extra, game.missing = result.perfect, result.extra, result.missing
        game.finished_at = at or now()
    return None


def give_up(game: Game, at: datetime) -> None:
    """Ends an unfinished game, such as when a race runs out of time."""
    result = load(game).result
    game.status = "lost"
    game.perfect, game.extra, game.missing = False, result.extra, result.missing
    game.finished_at = at


def hint(game: Game) -> None:
    if game.status != "playing":
        raise problem(409, "finished")
    if game.hints >= 3:
        raise problem(409, "no_more_hints")
    if game.hints == 0:
        # Remembered, so that the first hint doesn't keep revealing the next one after each guess.
        game.hinted = load(game).next_units()[0]
    game.hints += 1


def view(game: Game) -> GameOut:
    play = load(game)
    connected = play.connected
    return GameOut(
        id=game.id,
        mode=game.mode,
        map=game.map_id,
        day=game.day,
        number=_number(game),
        start=game.start,
        end=game.end,
        blocked=game.blocked,
        rule=Rule(**game.rule) if game.rule else None,
        challenge=game.challenge,
        limit=game.limit,
        hard=game.hard,
        status=game.status,
        guesses=[
            GuessOut(unit=g.unit, mark=g.mark, connected=g.unit in connected) for g in play.guesses
        ],
        hints=_hints(game, play),
        result=_result(game, play) if game.status != "playing" else None,
        next_at=closes(game.mode, game.day) if game.day and game.mode != "archive" else None,
    )


def _number(game: Game) -> int | None:
    if game.day is None:
        return None
    return week_number(game.day) if game.mode == "weekly" else day_number(game.day)


def _hints(game: Game, play: Play) -> HintsOut:
    """Outlines carry no ids, so the answer isn't spelled out in the response."""
    pack = play.route.pack
    left = play.next_units() if game.hints and game.status == "playing" else []
    shown = left if game.hints >= 2 else [u for u in left if u == game.hinted]
    initials = left if game.hints >= 3 else []
    return HintsOut(
        used=game.hints,
        outlines=[pack.shapes[u] for u in shown],
        initials=[{g: initial(pack.units[u].names[g], g) for g in LANGS} for u in initials],
    )


def _result(game: Game, play: Play) -> ResultOut:
    # A player who found a shortest answer sees their own, not another equally short one.
    own = play.won and game.extra == 0
    path = play.route.best_path(play.guessed if own else frozenset())
    ended = game.finished_at or now()
    return ResultOut(
        won=game.status == "won",
        perfect=game.perfect,
        extra=game.extra or 0,
        missing=game.missing or 0,
        path=path,
        missed=[] if play.won else [u for u in path if u not in play.guessed],
        seconds=int((ended - game.started_at) / timedelta(seconds=1)),
    )


def check_day(day: date, today: date) -> None:
    if not settings().first_day <= day <= today:
        raise problem(404, "no_day")
