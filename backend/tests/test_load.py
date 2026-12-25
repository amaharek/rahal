"""Heavier checks. Run with `make load`; they take about a minute."""

import asyncio
import contextlib
import json
import random
import time
import uuid
from dataclasses import dataclass, field
from typing import Any

import asyncpg
import httpx
import pytest
from websockets.asyncio.client import ClientConnection, connect

from app.packs import packs

from .conftest import NAME, SERVER, Client
from .helpers import answer, ok, sign_in

pytestmark = pytest.mark.load
PLAYERS = 100_000
DAY = "2029-01-03"


async def seed(db: Any) -> None:
    """A hundred thousand ranked players, each with a day, a week and an all-time total."""
    rng = random.Random(1)
    facts = packs()["world"].facts
    assert facts
    # A few large countries and many small ones, as in real life.
    countries = sorted(facts.countries)
    weights = [1 / (i + 1) for i in range(len(countries))]
    ids = [uuid.uuid4() for _ in range(PLAYERS)]
    home = rng.choices(countries, weights, k=PLAYERS)
    now = await db.fetchval("select now()")
    await db.copy_records_to_table(
        "players",
        records=[(p, f"Player {i}", home[i], True, now) for i, p in enumerate(ids)],
        columns=["id", "nickname", "country", "ranked", "created_at"],
    )
    rows = []
    for period, days in ((f"d:{DAY}", 1), ("w:2029-01-01", 3), ("all", 40)):
        for p, country in zip(ids, home, strict=True):
            points = sum(rng.choice((0, 50, 60, 70, 80, 90, 100)) for _ in range(min(days, 5)))
            seconds = rng.randint(20, 900) * days
            rows += [(period, scope, p, points, seconds) for scope in ("*", country)]
    await db.copy_records_to_table(
        "standings", records=rows, columns=["period", "scope", "player_id", "points", "seconds"]
    )
    await db.execute("analyze standings; analyze players")


async def test_rankings_are_fast_with_100_000_players(client: Client) -> None:
    client.headers["x-test-day"] = DAY
    await sign_in(client, uuid.uuid4())
    await ok(client.put("/api/profile", json={"nickname": "Me", "country": "EGY", "ranked": True}))
    db = await asyncpg.connect(f"postgresql://{SERVER}/{NAME}")
    await seed(db)
    # Put this player in the middle, where finding their place is the most work.
    me = uuid.UUID(client.cookies["rahal_player"].split(".")[0])
    await db.executemany(
        "insert into standings (period, scope, player_id, points, seconds) values ($1,$2,$3,$4,$5)",
        [
            (period, scope, me, points, 300)
            for period, points in ((f"d:{DAY}", 70), ("w:2029-01-01", 200), ("all", 330))
            for scope in ("*", "EGY")
        ],
    )
    await db.close()
    paths = [
        "/api/rankings?period=day",
        "/api/rankings?period=week",
        "/api/rankings?period=all",
        "/api/rankings?period=all&country=EGY",
        "/api/rankings/countries?period=day",
        "/api/rankings/countries?period=week",
    ]
    for path in paths:
        times = []
        for _ in range(5):
            began = time.perf_counter()
            found = await ok(client.get(path))
            times.append(time.perf_counter() - began)
        print(f"{path}: slowest of 5 took {max(times) * 1000:.0f} ms")
        assert max(times) < 1
        if "countries" not in path:
            assert found["me"]["place"] > 100 or "EGY" in path
            assert [r["place"] for r in found["near"]] == list(
                range(found["me"]["place"] - 2, found["me"]["place"] + 3)
            )


ROOMS, SEATS = 200, 4


async def test_200_races_at_once(database: None) -> None:
    """The server runs on its own, as in production, and 800 players race against it."""
    port = 8123
    server = await asyncio.create_subprocess_exec(
        *("uv", "run", "uvicorn", "app.main:app", "--port", str(port), "--log-level", "warning"),
        *("--proxy-headers", "--forwarded-allow-ips", "*", "--timeout-keep-alive", "130"),
    )
    base = f"http://127.0.0.1:{port}"
    try:
        async with httpx.AsyncClient() as probe:
            for _ in range(100):
                with contextlib.suppress(httpx.TransportError):
                    if (await probe.get(f"{base}/api/health")).status_code == 200:
                        break
                await asyncio.sleep(0.1)
        timings = Timings()
        rooms = [RoomRun(base, i, timings) for i in range(ROOMS)]
        gate = asyncio.Semaphore(20)
        await asyncio.gather(*(r.fill(gate) for r in rooms))
        began = time.perf_counter()
        # Races start spread over 4 seconds and overlap for most of their length.
        await asyncio.gather(*(r.race() for r in rooms))
        print(f"{ROOMS} races of {SEATS} took {time.perf_counter() - began:.0f} s together")
        for name in ("guess", "seen", "start"):
            values = sorted(getattr(timings, name))
            half, most = values[len(values) // 2], values[int(len(values) * 0.99)]
            print(f"{name}: {len(values)} times, half in {half:.0f} ms, 99% in {most:.0f} ms")
            assert most < 1000
        assert all(r.finished for r in rooms)
    finally:
        await asyncio.gather(*(r.close() for r in rooms))
        server.terminate()
        await server.wait()


@dataclass
class Timings:
    guess: list[float] = field(default_factory=list)  # Sending a guess and getting its mark.
    seen: list[float] = field(default_factory=list)  # Until everyone else sees that mark.
    start: list[float] = field(default_factory=list)  # Between the first and last to be told "go".


class RoomRun:
    def __init__(self, base: str, index: int, timings: Timings) -> None:
        self.index, self.timings, self.base = index, timings, base
        # Each player comes from an address of their own, as far as the rate limits know.
        self.people = [
            httpx.AsyncClient(
                base_url=base, timeout=20, headers={"X-Forwarded-For": f"10.{seat}.{index}.1"}
            )
            for seat in range(SEATS)
        ]
        self.sockets: list[ClientConnection] = []
        self.readers: list[asyncio.Task[None]] = []
        self.states: list[dict[str, Any]] = [{} for _ in range(SEATS)]
        self.went: list[float] = [0.0] * SEATS
        self.sent: dict[tuple[int, int], float] = {}
        self.news = asyncio.Condition()
        self.finished = False
        self.code = ""

    async def fill(self, gate: asyncio.Semaphore) -> None:
        async with gate:
            for seat, person in enumerate(self.people):
                profile = {"nickname": f"Racer {self.index}-{seat}", "country": "EGY"}
                await ok(person.put("/api/profile", json=profile))
                if seat == 0:
                    self.code = (await ok(person.post("/api/rooms", json={})))["code"]
                else:
                    await ok(person.post(f"/api/rooms/{self.code}/seat"))
                cookie = f"rahal_player={person.cookies['rahal_player']}"
                url = f"{self.base.replace('http', 'ws')}/api/rooms/{self.code}/live"
                socket = await connect(url, additional_headers={"Cookie": cookie})
                self.sockets.append(socket)
                self.readers.append(asyncio.create_task(self.read(seat, socket)))

    async def read(self, seat: int, socket: ClientConnection) -> None:
        async for message in socket:
            at, state = time.perf_counter(), json.loads(message)
            if state["phase"] == "racing" and not self.went[seat]:
                self.went[seat] = at
            for player in state["players"]:
                key = (player["number"], len(player["marks"]))
                if key in self.sent and player["number"] != seat + 1:
                    before = {p["number"]: len(p["marks"]) for p in self.states[seat]["players"]}
                    if before.get(player["number"], 0) < key[1]:
                        self.timings.seen.append((at - self.sent[key]) * 1000)
            async with self.news:
                self.states[seat] = state
                self.news.notify_all()

    async def until(self, phase: str) -> None:
        async with asyncio.timeout(60), self.news:
            await self.news.wait_for(lambda: all(s.get("phase") == phase for s in self.states))

    async def race(self) -> None:
        await asyncio.sleep(random.uniform(0, 4))
        await ok(self.people[0].post(f"/api/rooms/{self.code}/race"))
        await self.until("racing")
        self.timings.start.append((max(self.went) - min(self.went)) * 1000)
        await asyncio.gather(*(self.play(seat) for seat in range(SEATS)))
        await self.until("over")
        self.finished = True

    async def play(self, seat: int) -> None:
        """Guesses every 1 to 4 seconds, which is quicker than most people."""
        person = self.people[seat]
        game = await ok(person.post(f"/api/rooms/{self.code}/game"))
        path = answer(game)
        wrong = [u for u in ("ISL", "JPN", "MLT", "FJI") if u not in path][: seat + 1]
        for count, unit in enumerate([*wrong, *path], 1):
            await asyncio.sleep(random.uniform(1, 4))
            began = time.perf_counter()
            self.sent[(seat + 1, count)] = began
            reply = await person.post(f"/api/games/{game['id']}/guesses", json={"unit": unit})
            self.timings.guess.append((time.perf_counter() - began) * 1000)
            assert reply.status_code == 200, reply.text

    async def close(self) -> None:
        for reader in self.readers:
            reader.cancel()
        for socket in self.sockets:
            await socket.close()
        for person in self.people:
            await person.aclose()
