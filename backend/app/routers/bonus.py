"""The two bonus rounds after the daily game (PRD R-21, R-22)."""

import uuid

from fastapi import APIRouter

from rahal_engine import CommonGround, Round, common_ground, trivia

from ..db import Db
from ..errors import problem
from ..games import get_pack, load, own_game
from ..models import Game
from ..players import KnownPlayer
from ..schemas import Answers, BonusOut, CommonRound, MatchRound, NewGuess, Picks, Score, Verdict

router = APIRouter(prefix="/api/games/{game_id}/bonus")


async def _finished(db: Db, player: KnownPlayer, game_id: uuid.UUID) -> Game:
    game = await own_game(db, player, game_id)
    if game.status == "playing":
        raise problem(409, "not_finished")
    return game


def _rounds(game: Game) -> list[Round]:
    route = load(game).route
    # The same rounds for everyone, so friends can compare.
    return trivia(route.pack, [game.start, *route.best_path(), game.end], f"{game.day}")


def _common(game: Game) -> CommonGround:
    if found := common_ground(get_pack(game.map_id), game.start, game.end):
        return found
    raise problem(404, "no_game")


@router.get("")
async def rounds(game_id: uuid.UUID, db: Db, player: KnownPlayer) -> BonusOut:
    game = await _finished(db, player, game_id)
    common = common_ground(get_pack(game.map_id), game.start, game.end)
    return BonusOut(
        match=[
            MatchRound(kind=r.kind, units=list(r.units), options=list(r.options))
            for r in _rounds(game)
        ],
        common=CommonRound(facts=list(common.facts), total=len(common.answers)) if common else None,
    )


@router.post("/match")
async def match(game_id: uuid.UUID, asked: Picks, db: Db, player: KnownPlayer) -> Score:
    """Says how many are right, never which ones."""
    game = await _finished(db, player, game_id)
    for r in _rounds(game):
        if r.kind == asked.kind:
            return Score(right=r.right(asked.picks), total=len(r.units))
    raise problem(404, "no_game")


@router.post("/common")
async def common_guess(game_id: uuid.UUID, asked: NewGuess, db: Db, player: KnownPlayer) -> Verdict:
    return Verdict(right=asked.unit in _common(await _finished(db, player, game_id)).answers)


@router.get("/common/answers")
async def give_up(game_id: uuid.UUID, db: Db, player: KnownPlayer) -> Answers:
    return Answers(answers=sorted(_common(await _finished(db, player, game_id)).answers))
