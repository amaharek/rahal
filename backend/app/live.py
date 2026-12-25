"""Pushes room changes to everyone in the room, over WebSockets.

A change is announced through Postgres, so it reaches players connected to any server process.
Each room with someone connected here has one task that reads the room and hands it out.
"""

import asyncio
import contextlib
import logging
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass, field

import asyncpg
from fastapi import WebSocket, WebSocketDisconnect

from . import races
from .config import settings
from .db import Session
from .models import now

log = logging.getLogger("rahal.live")
BEAT = 5.0

# Someone who is gone has to join again, so their seat isn't refreshed (R-37).
SEEN = """
update seats set seen_at = now()
from unnest($1::text[], $2::uuid[]) as here(room, player)
where seats.room = here.room and seats.player_id = here.player
  and not seats."left" and seats.seen_at > now() - $3::interval
"""
DROPPED = """
with dropped as (
  update seats set seen_at = now() - $3::interval
  where room = $1 and player_id = $2 and seen_at > now() - $3::interval
)
select pg_notify('rooms', $1)
"""


@dataclass(eq=False)
class Connection:
    socket: WebSocket
    player: uuid.UUID | None
    news: asyncio.Event = field(default_factory=asyncio.Event)


@dataclass(eq=False)
class LiveRoom:
    connections: set[Connection] = field(default_factory=set)
    changed: asyncio.Event = field(default_factory=asyncio.Event)
    table: races.Table | None = None
    task: asyncio.Task[None] | None = None


class Hub:
    def __init__(self) -> None:
        self.rooms: dict[str, LiveRoom] = {}
        self.pool: asyncpg.Pool | None = None
        self.url = settings().database_url.replace("+asyncpg", "")

    @contextlib.asynccontextmanager
    async def running(self) -> AsyncIterator[None]:
        self.pool = await asyncpg.create_pool(self.url, min_size=1, max_size=4)
        task = asyncio.create_task(self._listen())
        try:
            yield
        finally:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
            for room in self.rooms.values():
                if room.task:
                    room.task.cancel()
            await self.pool.close()

    async def _listen(self) -> None:
        """Hears about changes and keeps connected players' seats. Reconnects when it has to."""
        while True:
            db = None
            try:
                db = await asyncpg.connect(self.url)
                await db.add_listener("rooms", lambda *a: self._wake(str(a[3])))
                # Whatever was announced while we weren't listening.
                for code in self.rooms:
                    self._wake(code)
                while True:
                    await self._beat(db)
                    await asyncio.sleep(BEAT)
            except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError) as e:
                log.warning("Lost the room channel, trying again: %s", e)
                await asyncio.sleep(1)
            finally:
                if db:
                    db.terminate()

    async def _beat(self, db: asyncpg.Connection) -> None:
        here = sorted(
            {(code, c.player) for code, r in self.rooms.items() for c in r.connections if c.player}
        )
        if here:
            codes, players = zip(*here, strict=True)
            await db.execute(SEEN, codes, players, races.SILENT + races.RETURN)

    def _wake(self, code: str) -> None:
        if room := self.rooms.get(code):
            room.changed.set()

    async def _run(self, code: str, room: LiveRoom) -> None:
        """Reads the room after every change, and when its own clock says something happens."""
        while room.connections:
            room.changed.clear()
            wait = 1.0
            try:
                async with Session() as db, db.begin():
                    room.table = await races.look(db, await races.find(db, code))
                wait = room.table.next_change(now())
                for connection in room.connections:
                    connection.news.set()
            except Exception:
                log.exception("Couldn't read room %s", code)
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(room.changed.wait(), wait)
        self.rooms.pop(code, None)

    async def serve(self, socket: WebSocket, code: str, player: uuid.UUID | None) -> None:
        """Keeps one browser up to date until it goes away."""
        assert self.pool
        connection = Connection(socket, player)
        room = self.rooms.setdefault(code, LiveRoom())
        room.connections.add(connection)
        if player:
            wait = races.SILENT + races.RETURN
            await self.pool.execute(SEEN, [code], [player], wait)
        await self.pool.execute("select pg_notify('rooms', $1)", code)
        if room.task is None or room.task.done():
            self.rooms[code] = room
            room.task = asyncio.create_task(self._run(code, room))
        sender = asyncio.create_task(self._send(connection, room))
        try:
            # Players send nothing here. Reading is how we notice that they left.
            while True:
                await socket.receive_text()
        except WebSocketDisconnect:
            pass
        finally:
            sender.cancel()
            room.connections.discard(connection)
            room.changed.set()
            if player and all(c.player != player for c in room.connections):
                await self.pool.execute(DROPPED, code, player, races.SILENT)

    async def _send(self, connection: Connection, room: LiveRoom) -> None:
        """A slow phone skips to the latest news and never holds up the others."""
        with contextlib.suppress(WebSocketDisconnect, RuntimeError):
            while True:
                await connection.news.wait()
                connection.news.clear()
                if room.table:
                    state = races.view(room.table, connection.player)
                    await connection.socket.send_text(state.model_dump_json())


hub = Hub()
