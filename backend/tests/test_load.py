"""Heavier checks. Run with `make load`; they take about a minute."""

import random
import time
import uuid
from typing import Any

import asyncpg
import pytest

from app.packs import packs

from .conftest import NAME, SERVER, Client
from .helpers import ok, sign_in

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
