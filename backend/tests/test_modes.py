import json
from collections.abc import Iterator
from datetime import date, timedelta
from pathlib import Path

import pytest

from app import packs
from app.config import settings
from rahal_engine import common_ground

from .conftest import Client
from .helpers import answer, finish, lose, ok


async def open_game(client: Client, mode: str, **more: object) -> dict:
    return await ok(client.post("/api/games", json={"mode": mode, **more}))


async def refused(client: Client, mode: str, **more: object) -> str:
    reply = await client.post("/api/games", json={"mode": mode, **more})
    return reply.json()["detail"]["code"]


# --- Practice (R-18) -----------------------------------------------------------------------------


async def test_practice_follows_every_setting(client: Client) -> None:
    world = packs.packs()["world"].units
    game = await open_game(
        client, "practice", continent="africa", blocked=["TCD", "COD"], extra="none"
    )
    path = answer(game)
    assert {world[u].continent for u in (game["start"], *path, game["end"])} == {"africa"}
    assert not {"TCD", "COD"} & {game["start"], *path, game["end"]}
    assert game["limit"] == len(path)
    game = await open_game(client, "practice", start="EGY", extra="unlimited", hard=True)
    assert (game["start"], game["limit"], game["hard"]) == ("EGY", None, True)
    game = await open_game(client, "practice", map="iraq")
    assert game["start"].startswith("IQ-")


async def test_practice_says_when_nothing_fits(client: Client) -> None:
    assert await refused(client, "practice", start="ESP", end="PRT") == "no_route"
    assert await refused(client, "practice", start="PRT", end="FRA", blocked=["ESP"]) == "no_route"
    assert await refused(client, "practice", start="ISL") == "no_route"
    assert await refused(client, "practice", blocked=["TCD", "COD", "EGY"]) == "no_route"
    assert await refused(client, "practice", start="nowhere") == "no_route"


async def test_unlimited_practice_never_ends_by_itself(client: Client) -> None:
    game = await open_game(client, "practice", start="ESP", end="AUT", extra="unlimited")
    for unit in ("JPN", "ISL", "FJI", "CUB", "MLT", "NZL", "MDG", "LKA", "PHL", "BHS", "JAM"):
        game = await ok(client.post(f"/api/games/{game['id']}/guesses", json={"unit": unit}))
    assert game["status"] == "playing"
    assert (await finish(client, game))["result"]["won"]


async def test_practice_is_a_new_game_every_time_and_never_counts(client: Client) -> None:
    first = await open_game(client, "practice", start="ESP", end="AUT")
    again = await open_game(client, "practice", start="ESP", end="AUT")
    assert first["id"] != again["id"]
    await finish(client, first)
    await lose(client, again)
    assert (await ok(client.get("/api/stats")))["played"] == 0


# --- Archive (R-19) ------------------------------------------------------------------------------


async def test_the_calendar_shows_how_each_day_went(client: Client) -> None:
    client.headers["x-test-day"] = "2026-12-04"
    await finish(client, await open_game(client, "daily"))
    client.headers["x-test-day"] = "2026-12-10"
    await finish(client, await open_game(client, "archive", day="2026-12-02"), extra=1)
    await lose(client, await open_game(client, "archive", day="2026-12-03"))
    await open_game(client, "archive", day="2026-12-05")
    days = await ok(client.get("/api/archive?month=2026-12-15"))
    assert [d["day"] for d in days] == [f"2026-12-{n:02}" for n in range(1, 11)]
    assert [d["result"] for d in days][:6] == [None, "1", "failed", "perfect", "playing", None]
    assert days[0]["number"] == 1
    # Archive games change neither the numbers nor the streak.
    stats = await ok(client.get("/api/stats"))
    assert (stats["played"], stats["best_streak"]) == (1, 1)


async def test_the_archive_is_the_same_route_everyone_had(client: Client) -> None:
    client.headers["x-test-day"] = "2026-12-04"
    daily = await open_game(client, "daily")
    client.cookies.clear()
    client.headers["x-test-day"] = "2026-12-20"
    past = await open_game(client, "archive", day="2026-12-04")
    assert (past["start"], past["end"]) == (daily["start"], daily["end"])
    assert past["number"] == 4
    assert past["next_at"] is None


async def test_there_is_no_archive_of_the_future(client: Client) -> None:
    client.headers["x-test-day"] = "2026-12-10"
    assert await refused(client, "archive", day="2026-12-11") == "no_day"
    assert await refused(client, "archive", day="2026-11-30") == "no_day"
    assert await ok(client.get("/api/archive?month=2027-01-01")) == []


async def test_a_random_past_game_is_one_you_have_not_played(client: Client) -> None:
    client.headers["x-test-day"] = "2026-12-04"
    for day in ("2026-12-01", "2026-12-03"):
        await finish(client, await open_game(client, "archive", day=day))
    for _ in range(5):
        assert await ok(client.get("/api/archive/random")) == {"day": "2026-12-02"}
    client.headers["x-test-day"] = "2026-12-01"
    assert (await client.get("/api/archive/random")).status_code == 404


async def test_a_daily_cannot_be_finished_later_to_save_a_streak(client: Client) -> None:
    client.headers["x-test-day"] = "2026-12-04T23:50"
    late = await open_game(client, "daily")
    client.headers["x-test-day"] = "2026-12-05T00:30"  # Still playing at midnight: fine.
    assert (await finish(client, late))["mode"] == "daily"
    assert (await ok(client.get("/api/stats")))["streak"] == 1
    forgotten = await open_game(client, "daily")
    client.headers["x-test-day"] = "2026-12-06T01:01"
    done = await finish(client, forgotten)
    assert done["mode"] == "archive"
    assert (await ok(client.get("/api/stats")))["played"] == 1


# --- Weekly (R-20) -------------------------------------------------------------------------------


async def test_the_weekly_has_one_rule_and_its_own_stats(client: Client) -> None:
    kinds = set()
    for monday in (date(2026, 12, 7) + timedelta(weeks=i) for i in range(3)):
        client.headers["x-test-day"] = str(monday + timedelta(days=2))
        game = await open_game(client, "weekly")
        assert game["day"] == str(monday)
        assert game["rule"]["kind"]
        kinds.add(game["rule"]["kind"])
        shut = game["blocked"][0]
        reply = await client.post(f"/api/games/{game['id']}/guesses", json={"unit": shut})
        assert reply.json()["detail"]["code"] == "not_allowed"
        assert (await finish(client, game))["result"]["perfect"]
    assert kinds == {"avoid", "coast", "border"}
    weekly = await ok(client.get("/api/stats?mode=weekly"))
    assert (weekly["played"], weekly["streak"]) == (3, 3)
    assert (await ok(client.get("/api/stats")))["played"] == 0


# --- Bonus rounds (R-21, R-22) -------------------------------------------------------------------


async def test_matching_says_how_many_but_not_which(client: Client) -> None:
    client.headers["x-test-day"] = "2026-12-04"
    game = await open_game(client, "daily")
    url = f"/api/games/{game['id']}/bonus"
    assert (await client.get(url)).status_code == 409
    await finish(client, game)
    bonus = await ok(client.get(url))
    flags = next(r for r in bonus["match"] if r["kind"] == "flag")
    world = packs.packs()["world"].units
    right = {u: flags["options"].index(world[u].flag) for u in flags["units"]}
    total = len(right)
    assert await ok(client.post(f"{url}/match", json={"kind": "flag", "picks": right})) == {
        "right": total,
        "total": total,
    }
    a, b, *_ = right
    swapped = {**right, a: right[b], b: right[a]}
    reply = await ok(client.post(f"{url}/match", json={"kind": "flag", "picks": swapped}))
    assert reply == {"right": total - 2, "total": total}


async def test_common_ground(client: Client) -> None:
    game = await open_game(client, "shared", start="ALB", end="FRA")
    await finish(client, game)
    url = f"/api/games/{game['id']}/bonus"
    common = (await ok(client.get(url)))["common"]
    assert common["facts"] == ["org:NATO", "sea:mediterranean"]
    for unit, right in (("GRC", True), ("EGY", False), ("FRA", False)):
        assert await ok(client.post(f"{url}/common", json={"unit": unit})) == {"right": right}
    answers = (await ok(client.get(f"{url}/common/answers")))["answers"]
    assert len(answers) == common["total"]
    assert "ESP" in answers


async def test_bonus_rounds_hide_when_there_is_nothing_to_ask(client: Client) -> None:
    world = packs.packs()["world"]
    assert common_ground(world, "MMR", "SWE") is None
    game = await open_game(client, "daily", map="egypt")
    await finish(client, game)
    assert await ok(client.get(f"/api/games/{game['id']}/bonus")) == {"match": [], "common": None}


# --- Maps (R-23, R-24) ---------------------------------------------------------------------------


async def test_the_arab_maps_match_their_official_lists(client: Client) -> None:
    maps = {m["id"]: m for m in await ok(client.get("/api/maps?lang=ar"))}
    assert {k: m["size"] for k, m in maps.items() if k != "world"} == {
        "egypt": 27,
        "saudi": 13,
        "iraq": 19,
        "tunisia": 24,
    }
    assert maps["egypt"]["name"] == "مصر"
    assert maps["egypt"]["group"] == "البلاد العربية"


@pytest.fixture
def a_new_map(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """A made-up country of nine regions in a square, added as data only."""
    langs = ("ar", "ur", "fa", "en", "es", "tr", "fr", "id")
    ids = [f"XX-{n}" for n in range(1, 10)]
    square = [[[0, 0], [0, 1], [1, 1], [0, 0]]]
    pack = {
        "id": "testland",
        "kind": "region",
        "released": True,
        "country": "XXX",
        "names": dict.fromkeys(langs, "Testland"),
        "units": {
            u: {
                "names": dict.fromkeys(langs, f"Region {u[-1]}"),
                "aliases": {},
                "pieces": [f"{u}#1"],
                "endpoint": True,
            }
            for u in ids
        },
        "edges": [
            [f"{ids[a]}#1", f"{ids[b]}#1"]
            for a in range(9)
            for b in range(9)
            if (b == a + 1 and b % 3) or b == a + 3
        ],
    }
    shapes = {
        "features": [
            {"id": u, "geometry": {"type": "MultiPolygon", "coordinates": [square]}} for u in ids
        ]
    }
    for existing in settings().packs_dir.iterdir():
        (tmp_path / existing.name).symlink_to(existing.resolve())
    (tmp_path / "testland").mkdir()
    (tmp_path / "testland" / "pack.json").write_text(json.dumps(pack))
    (tmp_path / "testland" / "shapes.json").write_text(json.dumps(shapes))
    monkeypatch.setattr(settings(), "packs_dir", tmp_path)
    packs.packs.cache_clear()
    yield
    packs.packs.cache_clear()


@pytest.mark.usefixtures("a_new_map")
async def test_a_new_map_needs_only_data(client: Client) -> None:
    maps = {m["id"]: m for m in await ok(client.get("/api/maps?lang=en"))}
    assert maps["testland"]["name"] == "Testland"
    assert len(await ok(client.get("/api/maps/testland/names?lang=tr"))) == 9
    await finish(client, await open_game(client, "daily", map="testland"))
    await finish(client, await open_game(client, "archive", map="testland", day="2026-12-09"))
    await finish(client, await open_game(client, "practice", map="testland"))
    assert (await ok(client.get("/api/stats?map=testland")))["played"] == 1
