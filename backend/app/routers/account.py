import uuid
from typing import Literal

from fastapi import APIRouter, Response

from .. import accounts, ranking, stats
from ..clock import Today, week_of
from ..db import Db
from ..games import get_pack, own_game
from ..limits import at_most
from ..models import Player
from ..players import COOKIE, AnyPlayer, KnownPlayer, MaybePlayer, set_cookie
from ..profiles import country_free_at
from ..schemas import Me, NewSession, Standing, StatsOut, TransferOut, TransferPreview

router = APIRouter(prefix="/api")


def describe(player: Player, games: int) -> Me:
    return Me(
        signed_in=player.user_id is not None,
        games=games,
        nickname=player.nickname,
        country=player.country,
        ranked=player.ranked,
        country_free_at=country_free_at(player),
    )


async def _me(db: Db, player: MaybePlayer) -> Me:
    if player is None:
        return Me(signed_in=False, games=0)
    return describe(player, await accounts.count_games(db, player))


@router.get("/me")
async def me(db: Db, player: MaybePlayer) -> Me:
    return await _me(db, player)


@router.post("/session")
async def sign_in(
    asked: NewSession, db: Db, player: MaybePlayer, today: Today, response: Response
) -> Me:
    account = await accounts.sign_in(db, player, accounts.user_from_token(asked.access_token))
    await ranking.record_today(db, account, today)
    set_cookie(response, account)
    return await _me(db, account)


@router.delete("/session", status_code=204)
async def sign_out(response: Response) -> None:
    response.delete_cookie(COOKIE)


@router.post("/transfer")
async def make_code(db: Db, player: AnyPlayer) -> TransferOut:
    transfer = await accounts.make_code(db, player)
    return TransferOut(code=transfer.code, expires_at=transfer.expires_at)


@router.get("/transfer/{code}", dependencies=[at_most(20, 600)])
async def preview_code(code: str, db: Db, player: MaybePlayer) -> TransferPreview:
    source = await accounts.find_code(db, code)
    return TransferPreview(
        theirs=await accounts.count_games(db, source),
        mine=await accounts.count_games(db, player) if player else 0,
    )


@router.post("/transfer/{code}", dependencies=[at_most(20, 600)])
async def use_code(code: str, db: Db, player: MaybePlayer, response: Response) -> Me:
    source = await accounts.use_code(db, code, player)
    set_cookie(response, source)
    return await _me(db, source)


@router.get("/stats")
async def my_stats(
    db: Db,
    player: MaybePlayer,
    today: Today,
    map: str = "world",
    mode: Literal["daily", "weekly"] = "daily",
) -> StatsOut:
    day = week_of(today) if mode == "weekly" else today
    return await stats.of_player(db, player, get_pack(map).id, day, mode)


@router.get("/games/{game_id}/standing")
async def standing(game_id: uuid.UUID, db: Db, player: KnownPlayer) -> Standing:
    return await stats.standing(db, await own_game(db, player, game_id))
