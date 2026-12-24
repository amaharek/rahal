"""Playing games. The rules live in rahal_engine; this turns them into saved rows and answers."""

import uuid
from datetime import date, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from rahal_engine import Game as Play
from rahal_engine import MapPack, Mark, Refusal, Route, daily_route, route_for
from rahal_engine.rules import Guess

from .clock import day_ends, day_number
from .config import settings
from .db import Db
from .errors import problem
from .initials import initial
from .models import Game, PlannedRoute, Player, now
from .packs import packs
from .schemas import GameOut, GuessOut, HintsOut, NewGame, ResultOut

LANGS = ("ar", "ur", "fa", "en", "es", "tr", "fr", "id")
DAILY = {"daily", "archive"}


def get_pack(map_id: str) -> MapPack:
    if pack := packs().get(map_id):
        return pack
    raise problem(404, "no_map")


async def planned_route(db: Db, kind: str, pack: MapPack, day: date) -> Route:
    """The saved route for a day, planned and saved now if this is the first time."""
    key = {"kind": kind, "map_id": pack.id, "day": day}
    row = await db.get(PlannedRoute, tuple(key.values()))
    if row is None:
        route = daily_route(pack, day)
        await db.execute(
            insert(PlannedRoute)
            .values(**key, start=route.start, end=route.end, blocked=sorted(route.blocked))
            .on_conflict_do_nothing()
        )
        row = await db.get_one(PlannedRoute, tuple(key.values()))
    return Route(pack, row.start, row.end, frozenset(row.blocked))


async def open_game(db: Db, player: Player, asked: NewGame, today: date) -> Game:
    """Starts a game, or returns the one this player already has for that day."""
    pack = get_pack(asked.map)
    day: date | None = None
    if asked.mode == "daily":
        day = today
        route = await planned_route(db, "daily", pack, day)
    else:
        found = route_for(pack, asked.start or "", asked.end or "", asked.blocked)
        if found is None:
            raise problem(422, "no_route")
        route = found
    values: dict[str, Any] = {
        "id": uuid.uuid4(),
        "player_id": player.id,
        "mode": asked.mode,
        "map_id": pack.id,
        "day": day,
        "start": route.start,
        "end": route.end,
        "blocked": sorted(route.blocked),
        "limit": Play.start(route).limit,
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
    game = (
        await db.scalars(
            select(Game).where(
                Game.player_id == player.id,
                Game.mode == asked.mode,
                Game.map_id == pack.id,
                Game.day == day,
            )
        )
    ).one()
    # Hard mode can still change until the first guess, never halfway through (R-25).
    if not game.guesses and not game.hints and game.hard != asked.hard:
        game.hard = asked.hard
    return game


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


def load(game: Game) -> Play:
    route = Route(get_pack(game.map_id), game.start, game.end, frozenset(game.blocked))
    guesses = [Guess(g["unit"], Mark(g["mark"])) for g in game.guesses]
    return Play(route, game.limit, guesses)


def guess(game: Game, unit: str) -> Refusal | None:
    play = load(game)
    outcome = play.guess(unit)
    if isinstance(outcome, Refusal):
        return outcome
    game.guesses = [*game.guesses, {"unit": unit, "mark": outcome}]
    if play.won or play.lost:
        result = play.result
        game.status = "won" if result.won else "lost"
        game.perfect, game.extra, game.missing = result.perfect, result.extra, result.missing
        game.finished_at = now()
    return None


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
        number=day_number(game.day) if game.day and game.mode in DAILY else None,
        start=game.start,
        end=game.end,
        blocked=game.blocked,
        limit=game.limit,
        hard=game.hard,
        status=game.status,
        guesses=[
            GuessOut(unit=g.unit, mark=g.mark, connected=g.unit in connected) for g in play.guesses
        ],
        hints=_hints(game, play),
        result=_result(game, play) if game.status != "playing" else None,
        next_at=day_ends(game.day) if game.day and game.mode == "daily" else None,
    )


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
