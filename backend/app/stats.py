"""How a player is doing, and how today went for everyone (R-15, R-16)."""

from collections import Counter
from collections.abc import Iterable
from datetime import date, timedelta
from math import ceil

from sqlalchemy import func, select

from .db import Db
from .errors import problem
from .models import Game, Player
from .schemas import Bucket, Standing, StatsOut

BIGGEST = 8  # +8 and above share a bucket


def outcome(status: str, perfect: bool, extra: int | None) -> str:
    if status != "won":
        return "failed"
    return "perfect" if perfect else str(min(extra or 0, BIGGEST))


def _worse(key: str) -> int:
    """Best first: perfect, 0, 1, 2 … failed."""
    return {"perfect": -1, "failed": 99}.get(key, int(key) if key.isdigit() else 0)


def _buckets(counts: Counter[tuple[str, bool]]) -> list[Bucket]:
    keys = {k for k, _ in counts} | {"perfect", "0", "1", "2", "3", "failed"}
    return [
        Bucket(key=k, clean=counts[k, False], hinted=counts[k, True])
        for k in sorted(keys, key=_worse)
    ]


def streaks(won_days: Iterable[date], today: date, step: int = 1) -> tuple[int, int]:
    """Days in a row with a win: now, and the longest ever. Today still counts as open.

    The Weekly Challenge counts weeks instead, with `step` 7 and Mondays for days.
    """
    best = run = 0
    last: date | None = None
    for day in sorted(won_days):
        run = run + 1 if last and day - last == timedelta(days=step) else 1
        best, last = max(best, run), day
    alive = last is not None and today - last <= timedelta(days=step)
    return (run if alive else 0), best


async def of_player(
    db: Db, player: Player | None, map_id: str, today: date, mode: str = "daily"
) -> StatsOut:
    """For the daily or the weekly. Practice and archive games never change these numbers."""
    games = (
        (
            await db.scalars(
                select(Game)
                .where(
                    Game.player_id == player.id,
                    Game.mode == mode,
                    Game.map_id == map_id,
                    Game.status != "playing",
                )
                .order_by(Game.day)
            )
        ).all()
        if player
        else []
    )
    won = [g for g in games if g.status == "won"]
    streak, best = streaks([g.day for g in won if g.day], today, 7 if mode == "weekly" else 1)
    counts = Counter((outcome(g.status, g.perfect, g.extra), g.hints > 0) for g in games)
    return StatsOut(
        played=len(games),
        won=len(won),
        streak=streak,
        best_streak=best,
        perfect=sum(g.perfect for g in games),
        no_hints=sum(g.hints == 0 for g in games),
        hints=sum(g.hints for g in games),
        last_ten=[g.status == "won" for g in games[-10:]],
        results=_buckets(counts),
    )


async def standing(db: Db, game: Game) -> Standing:
    if game.status == "playing" or game.day is None:
        raise problem(409, "not_finished")
    hinted_too = (Game.hints > 0).label("hinted")
    rows = await db.execute(
        select(Game.status, Game.perfect, Game.extra, hinted_too, func.count())
        .where(
            Game.mode == game.mode,
            Game.map_id == game.map_id,
            Game.day == game.day,
            Game.status != "playing",
        )
        .group_by(Game.status, Game.perfect, Game.extra, hinted_too)
    )
    counts: Counter[tuple[str, bool]] = Counter()
    for status, perfect, extra, hinted, count in rows:
        counts[outcome(status, perfect, extra), hinted] += count
    mine = outcome(game.status, game.perfect, game.extra)
    players = sum(counts.values())
    # Everyone who did as well or better, so a shared first place isn't sold as "top 1%".
    as_good = sum(n for (key, _), n in counts.items() if _worse(key) <= _worse(mine))
    return Standing(
        players=players,
        results=_buckets(counts),
        mine=mine,
        top_percent=ceil(100 * as_good / players),
    )
