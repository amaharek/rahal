"""Every past daily, free (PRD R-19, D-11)."""

import random
from datetime import date, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from ..clock import Today, day_number
from ..config import settings
from ..db import Db
from ..errors import problem
from ..games import get_pack
from ..models import Game
from ..players import MaybePlayer
from ..schemas import ArchiveDay, RandomDay
from ..stats import outcome

router = APIRouter(prefix="/api/archive")


async def _results(db: Db, player: MaybePlayer, map_id: str, since: date) -> dict[date, str]:
    if player is None:
        return {}
    rows = await db.scalars(
        select(Game)
        .where(
            Game.player_id == player.id,
            Game.map_id == map_id,
            Game.mode.in_(("daily", "archive")),
            Game.day >= since,
        )
        # A daily played on its own day comes last, so it wins over an archive game.
        .order_by(Game.mode)
    )
    return {
        g.day: "playing" if g.status == "playing" else outcome(g.status, g.perfect, g.extra)
        for g in rows
        if g.day
    }


@router.get("")
async def month(
    db: Db, player: MaybePlayer, today: Today, month: date, map: str = "world"
) -> list[ArchiveDay]:
    """The days of a month that can be played. `month` is any day in it."""
    pack = get_pack(map)
    day = max(month.replace(day=1), settings().first_day)
    found = await _results(db, player, pack.id, day)
    days = []
    while day <= today and (day.year, day.month) == (month.year, month.month):
        days.append(ArchiveDay(day=day, number=day_number(day), result=found.get(day)))
        day += timedelta(days=1)
    return days


@router.get("/random")
async def random_day(db: Db, player: MaybePlayer, today: Today, map: str = "world") -> RandomDay:
    """A past day, one that this player hasn't finished if there is any."""
    pack, first = get_pack(map), settings().first_day
    past = [first + timedelta(days=i) for i in range((today - first).days)]
    found = await _results(db, player, pack.id, first)
    fresh = [d for d in past if found.get(d, "playing") == "playing"]
    if not past:
        raise problem(404, "no_day")
    return RandomDay(day=random.choice(fresh or past))
