"""Challenge friends with a link (R-35)."""

import uuid

from sqlalchemy import select

from .codes import new_code
from .db import Db
from .errors import problem
from .models import Challenge, Game, Player
from .profiles import need_nickname
from .ranking import game_points, game_seconds
from .schemas import ChallengeOut, Entry

MOST_ENTRIES = 200


async def create(db: Db, player: Player, game: Game) -> Challenge:
    """Turns a player's own game into a challenge. That game becomes the first entry."""
    need_nickname(player)
    if game.mode not in ("practice", "shared"):
        raise problem(422, "not_practice")
    if game.challenge:
        return await db.get_one(Challenge, game.challenge)
    challenge = Challenge(
        code=new_code(),
        map_id=game.map_id,
        start=game.start,
        end=game.end,
        blocked=game.blocked,
        limit=game.limit,
        hard=game.hard,
    )
    db.add(challenge)
    await db.flush()
    game.challenge = challenge.code
    return challenge


async def find(db: Db, code: str) -> Challenge:
    if challenge := await db.get(Challenge, code.upper()):
        return challenge
    raise problem(404, "no_challenge")


async def view(db: Db, challenge: Challenge, me: uuid.UUID | None) -> ChallengeOut:
    rows = await db.execute(
        select(Game, Player)
        .join(Player, Player.id == Game.player_id)
        .where(Game.challenge == challenge.code, Player.hidden.is_(False))
        .order_by(Game.started_at)
        .limit(MOST_ENTRIES)
    )
    entries = []
    for game, player in rows:
        over = game.status != "playing"
        entries.append(
            Entry(
                nickname=player.nickname or "",
                country=player.country or "",
                status=game.status,
                perfect=game.perfect,
                extra=game.extra,
                hints=game.hints,
                points=game_points(game) if over else None,
                seconds=game_seconds(game) if over else None,
                me=player.id == me,
            )
        )
    # Best first, and those still playing at the end.
    entries.sort(key=lambda e: (e.points is None, -(e.points or 0), e.seconds or 0))
    return ChallengeOut(
        code=challenge.code,
        map=challenge.map_id,
        limit=challenge.limit,
        hard=challenge.hard,
        entries=entries,
    )
