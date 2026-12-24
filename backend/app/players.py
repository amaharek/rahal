"""Who is playing. Everyone gets a signed cookie that names their player, guests included."""

import hashlib
import hmac
import uuid
from typing import Annotated

from fastapi import Cookie, Depends, Response

from .config import settings
from .db import Db
from .errors import problem
from .models import Player

COOKIE = "rahal_player"
YEAR = 365 * 24 * 3600


def _sign(player_id: str) -> str:
    key = settings().secret_key.encode()
    return hmac.new(key, player_id.encode(), hashlib.sha256).hexdigest()


def set_cookie(response: Response, player: Player) -> None:
    value = f"{player.id}.{_sign(str(player.id))}"
    response.set_cookie(
        COOKIE,
        value,
        max_age=YEAR,
        httponly=True,
        samesite="lax",
        secure=settings().secure_cookies,
    )


def read_cookie(value: str | None) -> uuid.UUID | None:
    player_id, _, signature = (value or "").partition(".")
    if not signature or not hmac.compare_digest(signature, _sign(player_id)):
        return None
    return uuid.UUID(player_id)


async def _maybe_player(
    db: Db, rahal_player: Annotated[str | None, Cookie()] = None
) -> Player | None:
    player_id = read_cookie(rahal_player)
    return await db.get(Player, player_id) if player_id else None


MaybePlayer = Annotated[Player | None, Depends(_maybe_player)]


async def _known_player(player: MaybePlayer) -> Player:
    if player is None:
        raise problem(401, "no_player")
    return player


async def _any_player(db: Db, response: Response, player: MaybePlayer) -> Player:
    """The current player, or a new guest."""
    if player is None:
        player = Player()
        db.add(player)
        await db.flush()
        set_cookie(response, player)
    return player


KnownPlayer = Annotated[Player, Depends(_known_player)]
AnyPlayer = Annotated[Player, Depends(_any_player)]
