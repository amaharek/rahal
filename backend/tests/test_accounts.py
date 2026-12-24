import time
import uuid

import jwt

from app import limits
from app.config import settings

from .conftest import Client, NewClient
from .helpers import finish, lose, ok


def token(user: uuid.UUID, **claims: object) -> str:
    body = {"sub": str(user), "aud": "authenticated", "exp": time.time() + 60, **claims}
    return jwt.encode(body, settings().jwt_secret, algorithm="HS256")


async def sign_in(client: Client, user: uuid.UUID) -> dict:
    return await ok(client.post("/api/session", json={"access_token": token(user)}))


async def play(
    client: Client, day: str, *, win: bool = True, extra: int = 0, hints: int = 0
) -> dict:
    client.headers["x-test-day"] = day
    game = await ok(client.post("/api/games", json={"mode": "daily"}))
    for _ in range(hints):
        await ok(client.post(f"/api/games/{game['id']}/hints"))
    return await (finish(client, game, extra) if win else lose(client, game))


async def stats(client: Client, map_id: str = "world") -> dict:
    return await ok(client.get(f"/api/stats?map={map_id}"))


async def test_stats_add_up(client: Client) -> None:
    await play(client, "2027-01-01")
    await play(client, "2027-01-02", extra=1)
    await play(client, "2027-01-03", win=False)
    await play(client, "2027-01-04", hints=2)
    await play(client, "2027-01-05")
    s = await stats(client)
    assert (s["played"], s["won"], s["perfect"]) == (5, 4, 3)
    assert (s["streak"], s["best_streak"]) == (2, 2)
    assert (s["hints"], s["no_hints"]) == (2, 4)
    assert s["last_ten"] == [True, True, False, True, True]
    by_key = {b["key"]: (b["clean"], b["hinted"]) for b in s["results"]}
    assert by_key["perfect"] == (2, 1)
    assert by_key["1"] == (1, 0)
    assert by_key["failed"] == (1, 0)
    # A missed day ends the streak, but only once that day is over.
    client.headers["x-test-day"] = "2027-01-06"
    assert (await stats(client))["streak"] == 2
    client.headers["x-test-day"] = "2027-01-07"
    assert (await stats(client))["streak"] == 0


async def test_each_map_and_only_the_daily_counts(client: Client) -> None:
    await finish(
        client,
        await ok(client.post("/api/games", json={"mode": "shared", "start": "ESP", "end": "AUT"})),
    )
    assert (await stats(client))["played"] == 0
    egypt = await ok(client.post("/api/games", json={"mode": "daily", "map": "egypt"}))
    await finish(client, egypt)
    assert (await stats(client, "egypt"))["played"] == 1
    assert (await stats(client))["played"] == 0


async def test_guest_stats_survive_signing_in_and_a_second_device(new_client: NewClient) -> None:
    user = uuid.uuid4()
    phone, laptop = await new_client(), await new_client()
    await play(phone, "2027-01-02")
    assert (await sign_in(phone, user)) == {"signed_in": True, "games": 1}
    # The laptop played as a guest too: one day the phone also played, and one it didn't.
    await play(laptop, "2027-01-02", win=False)
    await play(laptop, "2027-01-03")
    assert (await sign_in(laptop, user))["games"] == 2
    for device in (phone, laptop):
        s = await stats(device)
        assert (s["played"], s["won"], s["best_streak"]) == (2, 2, 2)


async def test_signing_out_and_another_person_signing_in(client: Client) -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    await play(client, "2027-01-02")
    await sign_in(client, first)
    # Without signing out first: the second person must not take the first one's games.
    assert (await sign_in(client, second))["games"] == 0
    assert (await sign_in(client, first))["games"] == 1
    await ok(client.delete("/api/session"))
    assert await ok(client.get("/api/me")) == {"signed_in": False, "games": 0}


async def test_bad_tokens_are_refused(client: Client) -> None:
    good = {"sub": str(uuid.uuid4()), "aud": "authenticated", "exp": time.time() + 60}
    for body, key in (
        (good, "a-completely-different-secret-of-some-length"),
        ({**good, "exp": time.time() - 5}, settings().jwt_secret),
        ({**good, "aud": "anon"}, settings().jwt_secret),
    ):
        reply = await client.post("/api/session", json={"access_token": jwt.encode(body, key)})
        assert reply.json()["detail"]["code"] == "bad_sign_in"


async def test_moving_stats_with_a_code(new_client: NewClient) -> None:
    old, new = await new_client(), await new_client()
    await play(old, "2027-01-02")
    await play(old, "2027-01-03")
    await play(new, "2027-01-03", win=False)
    code = (await ok(old.post("/api/transfer")))["code"]
    # The warning comes first, and changes nothing.
    assert await ok(new.get(f"/api/transfer/{code}")) == {"theirs": 2, "mine": 1}
    assert (await stats(new))["played"] == 1
    typed = f"{code[:4].lower()}-{code[4:].lower()}"
    await ok(new.post(f"/api/transfer/{typed}"))
    assert (await stats(new))["won"] == 2
    again = await (await new_client()).post(f"/api/transfer/{code}")
    assert again.json()["detail"]["code"] == "bad_code"


async def test_codes_cannot_be_guessed_by_trying(client: Client) -> None:
    limits._hits.clear()
    replies = [await client.get(f"/api/transfer/AAAA{i:04}") for i in range(21)]
    assert [r.status_code for r in replies[:20]] == [404] * 20
    assert replies[20].status_code == 429
    limits._hits.clear()


async def test_todays_chart(new_client: NewClient) -> None:
    people = [await new_client() for _ in range(4)]
    day = "2027-02-01"
    games = [
        await play(people[0], day),
        await play(people[1], day, extra=1, hints=1),
        await play(people[2], day, extra=1),
        await play(people[3], day, win=False),
    ]
    charts = [
        await ok(p.get(f"/api/games/{g['id']}/standing"))
        for p, g in zip(people, games, strict=True)
    ]
    assert [c["players"] for c in charts] == [4] * 4
    assert [c["mine"] for c in charts] == ["perfect", "1", "1", "failed"]
    assert [c["top_percent"] for c in charts] == [25, 75, 75, 100]


async def test_the_chart_waits_for_the_end(client: Client) -> None:
    game = await ok(client.post("/api/games", json={"mode": "daily"}))
    assert (await client.get(f"/api/games/{game['id']}/standing")).status_code == 409


async def test_hard_mode_cannot_change_halfway(client: Client) -> None:
    async def open_with(hard: bool) -> dict:
        return await ok(client.post("/api/games", json={"mode": "daily", "hard": hard}))

    assert not (await open_with(False))["hard"]
    game = await open_with(True)
    assert game["hard"]
    await ok(client.post(f"/api/games/{game['id']}/hints"))
    assert (await open_with(False))["hard"]
