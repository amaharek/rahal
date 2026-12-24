import uuid

from fastapi import APIRouter

from .. import games
from ..clock import Today
from ..db import Db
from ..errors import problem
from ..players import AnyPlayer, KnownPlayer
from ..schemas import GameOut, NewGame, NewGuess

router = APIRouter(prefix="/api/games")


@router.post("")
async def open_game(asked: NewGame, db: Db, player: AnyPlayer, today: Today) -> GameOut:
    return games.view(await games.open_game(db, player, asked, today))


@router.get("/{game_id}")
async def see(game_id: uuid.UUID, db: Db, player: KnownPlayer) -> GameOut:
    return games.view(await games.own_game(db, player, game_id))


@router.post("/{game_id}/guesses")
async def guess(game_id: uuid.UUID, asked: NewGuess, db: Db, player: KnownPlayer) -> GameOut:
    game = await games.own_game(db, player, game_id, lock=True)
    if refusal := games.guess(game, asked.unit):
        raise problem(422, refusal)
    return games.view(game)


@router.post("/{game_id}/hints")
async def hint(game_id: uuid.UUID, db: Db, player: KnownPlayer) -> GameOut:
    game = await games.own_game(db, player, game_id, lock=True)
    games.hint(game)
    return games.view(game)
