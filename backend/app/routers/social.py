"""Profiles, rankings and challenge links (Phase 4)."""

import uuid
from typing import Literal

from fastapi import APIRouter

from .. import challenges, profiles, ranking
from ..accounts import count_games
from ..clock import Today
from ..db import Db
from ..errors import problem
from ..games import own_game
from ..limits import at_most
from ..players import AnyPlayer, KnownPlayer, MaybePlayer
from ..schemas import (
    ChallengeCode,
    ChallengeOut,
    CountriesOut,
    Me,
    NewChallenge,
    NewProfile,
    RankingOut,
)
from .account import describe

router = APIRouter(prefix="/api")


@router.put("/profile", dependencies=[at_most(60, 600)])
async def save_profile(asked: NewProfile, db: Db, player: AnyPlayer, today: Today) -> Me:
    if profiles.update(player, asked):
        await db.flush()
        await ranking.record_today(db, player, today)
    return describe(player, await count_games(db, player))


@router.get("/rankings/countries")
async def countries(db: Db, today: Today, period: Literal["day", "week"] = "day") -> CountriesOut:
    return await ranking.countries(db, ranking.period_key(period, today))


@router.get("/rankings")
async def rankings(
    db: Db,
    player: MaybePlayer,
    today: Today,
    period: Literal["day", "week", "all"] = "day",
    country: str | None = None,
) -> RankingOut:
    if country and country not in profiles.countries():
        raise problem(422, "bad_country")
    key = ranking.period_key(period, today)
    return await ranking.ranking(db, player, key, country or ranking.WORLD)


@router.post("/players/{player_id}/report", status_code=204, dependencies=[at_most(30, 3600)])
async def report(player_id: uuid.UUID, db: Db, player: KnownPlayer) -> None:
    await ranking.report(db, player, player_id)


@router.post("/challenges", dependencies=[at_most(60, 3600)])
async def challenge(asked: NewChallenge, db: Db, player: KnownPlayer) -> ChallengeCode:
    game = await own_game(db, player, asked.game, lock=True)
    return ChallengeCode(code=(await challenges.create(db, player, game)).code)


@router.get("/challenges/{code}")
async def see_challenge(code: str, db: Db, player: MaybePlayer) -> ChallengeOut:
    found = await challenges.find(db, code)
    return await challenges.view(db, found, player.id if player else None)
