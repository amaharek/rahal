"""Who is playing. Everyone gets a signed key that names their player, guests included.

Browsers keep it in a cookie that scripts can't read. The phone apps' pages live at another
address, where cookies don't work, so they get it in a header and send it back in another.
"""

import hashlib
import hmac
import uuid
from typing import Annotated

from fastapi import Cookie, Depends, Header, Request, Response

from .config import settings
from .db import Db
from .errors import problem
from .models import Player

COOKIE = "rahal_player"
KEY_HEADER = "X-Rahal-Player"
YEAR = 365 * 24 * 3600


def _sign(player_id: str) -> str:
    key = settings().secret_key.encode()
    return hmac.new(key, player_id.encode(), hashlib.sha256).hexdigest()


class Device:
    """Whatever is asking: a browser or one of the apps."""

    def __init__(self, request: Request, response: Response) -> None:
        # Browsers write this header themselves, so a script on the website can't pretend
        # to be the app and read the key.
        self.is_app = request.headers.get("origin") in settings().origins
        self.response = response

    def remember(self, player: Player) -> None:
        key = f"{player.id}.{_sign(str(player.id))}"
        if self.is_app:
            self.response.headers[KEY_HEADER] = key
            return
        self.response.set_cookie(
            COOKIE,
            key,
            max_age=YEAR,
            httponly=True,
            samesite="lax",
            secure=settings().secure_cookies,
        )

    def forget(self) -> None:
        if self.is_app:
            self.response.headers[KEY_HEADER] = ""
        else:
            self.response.delete_cookie(COOKIE)


ThisDevice = Annotated[Device, Depends()]


def read_key(value: str | None) -> uuid.UUID | None:
    player_id, _, signature = (value or "").partition(".")
    if not signature or not hmac.compare_digest(signature, _sign(player_id)):
        return None
    return uuid.UUID(player_id)


async def _maybe_player(
    db: Db,
    rahal_player: Annotated[str | None, Cookie()] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> Player | None:
    player_id = read_key(authorization.removeprefix("Bearer ") if authorization else rahal_player)
    return await db.get(Player, player_id) if player_id else None


MaybePlayer = Annotated[Player | None, Depends(_maybe_player)]


async def _known_player(player: MaybePlayer) -> Player:
    if player is None:
        raise problem(401, "no_player")
    return player


async def _any_player(db: Db, device: ThisDevice, player: MaybePlayer) -> Player:
    """The current player, or a new guest."""
    if player is None:
        player = Player()
        db.add(player)
        await db.flush()
        device.remember(player)
    return player


KnownPlayer = Annotated[Player, Depends(_known_player)]
AnyPlayer = Annotated[Player, Depends(_any_player)]
