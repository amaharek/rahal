"""Private rooms for live races (Phase 5). Guesses go through /api/games, like everywhere else."""

from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Cookie, HTTPException, WebSocket

from .. import races
from ..config import settings
from ..db import Db, Session
from ..limits import at_most
from ..live import hub
from ..models import Player, Room
from ..players import KnownPlayer, MaybePlayer, read_key
from ..schemas import GameOut, RoomOut, RoomSettings

router = APIRouter(prefix="/api/rooms")
PROTOCOL = "rahal"


async def _view(db: Db, room: Room, player: Player | None) -> RoomOut:
    return races.view(await races.look(db, room), player.id if player else None)


@router.post("", dependencies=[at_most(60, 3600)])
async def create(asked: RoomSettings, db: Db, player: KnownPlayer) -> RoomOut:
    return await _view(db, await races.create(db, player, asked), player)


# The limit is what keeps strangers from trying codes until one works.
@router.get("/{code}", dependencies=[at_most(120, 60)])
async def see(code: str, db: Db, player: MaybePlayer) -> RoomOut:
    return await _view(db, await races.find(db, code), player)


@router.put("/{code}")
async def change(code: str, asked: RoomSettings, db: Db, player: KnownPlayer) -> RoomOut:
    return await _view(db, await races.change(db, code, player, asked), player)


@router.post("/{code}/seat", dependencies=[at_most(120, 60)])
async def join(code: str, db: Db, player: KnownPlayer) -> RoomOut:
    return await _view(db, await races.join(db, code, player), player)


@router.delete("/{code}/seat", status_code=204)
async def leave(code: str, db: Db, player: KnownPlayer) -> None:
    await races.leave(db, code, player)


@router.post("/{code}/race")
async def start(code: str, db: Db, player: KnownPlayer) -> RoomOut:
    return await _view(db, await races.start(db, code, player), player)


@router.post("/{code}/game")
async def my_game(code: str, db: Db, player: KnownPlayer) -> GameOut:
    return await races.my_game(db, code, player)


@router.websocket("/{code}/live")
async def live(
    socket: WebSocket, code: str, rahal_player: Annotated[str | None, Cookie()] = None
) -> None:
    key = rahal_player
    protocol = None
    origin = socket.headers.get("origin")
    if origin in settings().origins:
        # Pages can't add headers to a live connection. The app puts its key in the one list it
        # can send, after the name of the protocol, which keeps it out of addresses and logs.
        protocol, key = (*socket.scope["subprotocols"], None, None)[:2]
        if protocol != PROTOCOL:
            protocol = key = None
    # Another website must not be able to listen in through a player's browser.
    elif origin and urlsplit(origin).netloc != socket.headers.get("host"):
        await socket.close(4403)
        return
    await socket.accept(protocol)
    try:
        async with Session() as db:
            room = await races.find(db, code)
    except HTTPException:
        await socket.close(4404)
        return
    await hub.serve(socket, room.code, read_key(key))
