import uuid

import pytest

from app import ranking
from app.db import Session
from app.models import Player
from app.nicknames import tidy
from app.ranking import points

from .conftest import Client, NewClient
from .helpers import finish, lose, ok, sign_in


async def join(client: Client, nickname: str, country: str = "EGY") -> dict:
    await sign_in(client, uuid.uuid4())
    profile = {"nickname": nickname, "country": country, "ranked": True}
    return await ok(client.put("/api/profile", json=profile))


async def play(
    client: Client, day: str, *, extra: int = 0, hints: int = 0, win: bool = True
) -> None:
    client.headers["x-test-day"] = day
    game = await ok(client.post("/api/games", json={"mode": "daily"}))
    for _ in range(hints):
        await ok(client.post(f"/api/games/{game['id']}/hints"))
    await (finish(client, game, extra) if win else lose(client, game))


async def board(client: Client, period: str = "day", country: str = "") -> dict:
    more = f"&country={country}" if country else ""
    return await ok(client.get(f"/api/rankings?period={period}{more}"))


def names(found: dict) -> list[str]:
    return [r["nickname"] for r in found["top"]]


def test_points() -> None:
    assert points(True, True, 0, 0) == 100
    assert points(True, False, 0, 0) == 90
    assert points(True, False, 2, 1) == 65
    assert points(True, True, 0, 3) == 85
    assert points(True, False, 8, 3) == 5
    assert points(False, False, 0, 0) == 0


async def test_day_week_and_all_time(new_client: NewClient) -> None:
    a, b = await new_client(), await new_client()
    await join(a, "Amal"), await join(b, "Badr", "MAR")
    await play(a, "2028-01-03"), await play(b, "2028-01-03", extra=1)  # Monday: 100 and 80
    await play(a, "2028-01-04", win=False), await play(b, "2028-01-04", hints=1)  # 0 and 95
    today = await board(a)
    assert [(r["nickname"], r["points"]) for r in today["top"]] == [("Badr", 95), ("Amal", 0)]
    assert (today["me"]["place"], today["players"]) == (2, 2)
    week = await board(a, "week")
    assert [(r["nickname"], r["points"]) for r in week["top"]] == [("Badr", 175), ("Amal", 100)]
    # The same views inside one country.
    assert names(await board(a, "week", "EGY")) == ["Amal"]
    assert names(await board(a, "week", "MAR")) == ["Badr"]
    a.headers["x-test-day"] = "2028-01-10"
    assert (await board(a, "week"))["players"] == 0
    assert (await board(a, "all"))["players"] >= 2


async def test_equal_points_go_by_time(new_client: NewClient) -> None:
    quick, slow = await new_client(), await new_client()
    await join(quick, "Quick"), await join(slow, "Slow")
    for c, seconds in ((slow, 90), (quick, 30)):
        await play(c, "2028-02-01")
        async with Session() as db, db.begin():
            me = await ok(c.get("/api/rankings"))
            row = await db.get_one(
                ranking.Standing, ("d:2028-02-01", "*", uuid.UUID(me["me"]["player"]))
            )
            row.seconds = seconds
    assert names(await board(quick)) == ["Quick", "Slow"]


async def test_only_joined_accounts_are_ranked_and_only_once(new_client: NewClient) -> None:
    guest = await new_client()
    await play(guest, "2028-03-01")
    assert (await board(guest))["players"] == 0
    refused = await guest.put(
        "/api/profile", json={"nickname": "Guest", "country": "EGY", "ranked": True}
    )
    assert refused.json()["detail"]["code"] == "sign_in_first"
    # Joining right after playing counts today's game, once.
    await join(guest, "Late")
    assert (await board(guest))["me"]["points"] == 100
    await ok(
        guest.put("/api/profile", json={"nickname": "Later", "country": "EGY", "ranked": True})
    )
    assert (await board(guest, "week"))["me"]["points"] == 100
    # Practice, archive and weekly games add nothing.
    for mode in (
        {"mode": "practice"},
        {"mode": "archive", "day": "2028-02-10"},
        {"mode": "weekly"},
    ):
        await finish(guest, await ok(guest.post("/api/games", json=mode)))
    assert (await board(guest, "all"))["me"]["points"] == 100


async def test_forged_results_are_rejected(new_client: NewClient) -> None:
    cheat, victim = await new_client(), await new_client()
    await join(cheat, "Cheat"), await join(victim, "Victim")
    for c in (cheat, victim):
        c.headers["x-test-day"] = "2028-04-01"
    mine = await ok(cheat.post("/api/games", json={"mode": "daily"}))
    theirs = await ok(victim.post("/api/games", json={"mode": "daily"}))
    # A result can't be sent at all.
    won = {"mode": "daily", "status": "won", "perfect": True, "points": 100}
    assert (await cheat.post("/api/games", json=won)).status_code == 422
    forged = {"unit": "FRA", "mark": "on_track", "status": "won"}
    assert (await cheat.post(f"/api/games/{mine['id']}/guesses", json=forged)).status_code == 422
    for method in ("PUT", "PATCH"):
        reply = await cheat.request(method, f"/api/games/{mine['id']}", json=won)
        assert reply.status_code == 405
    # Nor can someone else's game be touched, or their name be borrowed.
    reply = await cheat.post(f"/api/games/{theirs['id']}/guesses", json={"unit": "FRA"})
    assert reply.status_code == 404
    victim_id = (victim.cookies["rahal_player"]).split(".")[0]
    cheat.cookies.set("rahal_player", f"{victim_id}.{'0' * 64}", domain="rahal.test")
    assert (await cheat.get(f"/api/games/{theirs['id']}")).status_code == 401
    # A finished game stays finished.
    await lose(victim, theirs)
    reply = await victim.post(f"/api/games/{theirs['id']}/guesses", json={"unit": "FRA"})
    assert reply.json()["detail"]["code"] == "finished"
    found = await board(victim)
    assert [(r["nickname"], r["points"]) for r in found["top"]] == [("Victim", 0)]


async def test_country_can_change_once_in_30_days(new_client: NewClient) -> None:
    c = await new_client()
    me = await join(c, "Mover", "TUN")
    assert me["country_free_at"]
    moved = await c.put("/api/profile", json={"nickname": "Mover", "country": "DZA"})
    assert moved.json()["detail"]["code"] == "country_locked"
    await play(c, "2028-05-01")
    async with Session() as db, db.begin():
        found = await board(c)
        player = await db.get_one(Player, uuid.UUID(found["me"]["player"]))
        assert player.country_since
        player.country_since = player.country_since.replace(year=2020)
    await ok(c.put("/api/profile", json={"nickname": "Mover", "country": "DZA"}))
    await play(c, "2028-05-02")
    # Each result stays with the country it was earned for.
    assert names(await board(c, "week", "TUN")) == ["Mover"]
    assert (await board(c, "week", "DZA"))["me"]["points"] == 100
    assert (await board(c, "week"))["me"]["points"] == 200


async def test_countries_need_enough_players(
    new_client: NewClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(ranking, "FEWEST_PLAYERS", 2)
    for nickname, country, extra in (("a1", "IRQ", 0), ("a2", "IRQ", 1), ("b1", "OMN", 0)):
        c = await new_client()
        await join(c, nickname, country)
        await play(c, "2028-06-01", extra=extra)
    c.headers["x-test-day"] = "2028-06-01"
    found = await ok(c.get("/api/rankings/countries"))
    assert found["countries"] == [{"place": 1, "country": "IRQ", "average": 90.0, "players": 2}]


async def test_reported_players_disappear(new_client: NewClient) -> None:
    bad = await new_client()
    await join(bad, "Trouble")
    await play(bad, "2028-07-01")
    target = (await board(bad))["me"]["player"]
    others = [await new_client() for _ in range(ranking.REPORTS_TO_HIDE)]
    for i, c in enumerate(others):
        await join(c, f"Reader {i}")
        c.headers["x-test-day"] = "2028-07-01"
    assert "Trouble" in names(await board(others[0]))
    await ok(others[0].post(f"/api/players/{target}/report"))
    # Gone at once for the one who reported, and still there for the rest.
    assert "Trouble" not in names(await board(others[0]))
    assert "Trouble" in names(await board(others[1]))
    for c in (others[0], *others[1:]):
        await ok(c.post(f"/api/players/{target}/report"))
    outsider = await new_client()
    outsider.headers["x-test-day"] = "2028-07-01"
    assert (await board(outsider))["players"] == 0
    # A person can bring them back, with their points.
    async with Session() as db, db.begin():
        await ranking.set_hidden(db, await db.get_one(Player, uuid.UUID(target)), False)
    assert names(await board(outsider)) == ["Trouble"]


@pytest.mark.parametrize("name", ["Hassan", "كسرى", "علی‌رضا", "José Núñez", "Çağla", "Amina 7"])
def test_real_names_are_fine(name: str) -> None:
    assert tidy(name) == name


@pytest.mark.parametrize(
    "name",
    [
        "F.u.c.k",
        "fuuuck",
        "sh1t",
        "شرموطة",
        "گانڈو",
        "orospu",
        "kontol",
        "merde",
        "puta",
        "كس امك",
        "admin",
        "رحّال",
        "x",
        "a\u202eb",
        "😀😀",
        "12345",
        "a" * 21,
    ],
)
def test_bad_nicknames_are_not(name: str) -> None:
    assert tidy(name) is None


async def test_friends_play_a_challenge_without_accounts(new_client: NewClient) -> None:
    host, friend, stranger = [await new_client() for _ in range(3)]
    game = await ok(
        host.post(
            "/api/games",
            json={"mode": "practice", "start": "ESP", "end": "AUT", "extra": "none", "hard": True},
        )
    )
    assert (await host.post("/api/challenges", json={"game": game["id"]})).status_code == 403
    await ok(host.put("/api/profile", json={"nickname": "Host", "country": "EGY"}))
    code = (await ok(host.post("/api/challenges", json={"game": game["id"]})))["code"]
    assert (await ok(host.post("/api/challenges", json={"game": game["id"]})))["code"] == code
    await ok(host.post(f"/api/games/{game['id']}/hints"))
    await finish(host, game)
    needs_name = await friend.post("/api/games", json={"mode": "challenge", "challenge": code})
    assert needs_name.json()["detail"]["code"] == "need_nickname"
    await ok(friend.put("/api/profile", json={"nickname": "صديق", "country": "JOR"}))
    theirs = await ok(
        friend.post("/api/games", json={"mode": "challenge", "challenge": code.lower()})
    )
    assert (theirs["start"], theirs["limit"], theirs["hard"]) == ("ESP", game["limit"], True)
    seen = await ok(stranger.get(f"/api/challenges/{code}"))
    assert [(e["nickname"], e["status"], e["points"]) for e in seen["entries"]] == [
        ("Host", "won", 95),
        ("صديق", "playing", None),
    ]
    await finish(friend, theirs)
    entries = (await ok(friend.get(f"/api/challenges/{code}")))["entries"]
    assert [(e["nickname"], e["hints"], e["me"]) for e in entries] == [
        ("صديق", 0, True),
        ("Host", 1, False),
    ]
    # One try each: opening it again shows the same game.
    again = await ok(friend.post("/api/games", json={"mode": "challenge", "challenge": code}))
    assert again["id"] == theirs["id"]
    assert (await stranger.get("/api/challenges/NOTACODE")).status_code == 404


async def test_a_shared_daily_cannot_become_a_challenge(client: Client) -> None:
    await ok(client.put("/api/profile", json={"nickname": "Host", "country": "EGY"}))
    game = await ok(client.post("/api/games", json={"mode": "daily"}))
    reply = await client.post("/api/challenges", json={"game": game["id"]})
    assert reply.json()["detail"]["code"] == "not_practice"
