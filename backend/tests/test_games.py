import asyncio
import json
import time
import uuid

from app.initials import initial
from app.packs import packs

from .conftest import Client, NewClient
from .helpers import answer, finish, lose, ok


async def daily(client: Client, **more: object) -> dict:
    return await ok(client.post("/api/games", json={"mode": "daily", "lang": "ar", **more}))


async def test_everyone_gets_the_same_daily(new_client: NewClient) -> None:
    a, b = [await daily(await new_client()) for _ in range(2)]
    assert (a["start"], a["end"]) == (b["start"], b["end"])
    assert a["id"] != b["id"]
    assert a["number"] == 37
    assert a["next_at"].startswith("2027-01-07T00:00:00")


async def test_the_day_changes_the_route(client: Client) -> None:
    today = await daily(client)
    tomorrow = await ok(
        client.post("/api/games", json={"mode": "daily"}, headers={"x-test-day": "2027-01-07"})
    )
    assert (today["start"], today["end"]) != (tomorrow["start"], tomorrow["end"])


async def test_opening_twice_is_one_game(client: Client) -> None:
    await daily(client)
    first, second = await asyncio.gather(daily(client), daily(client))
    assert first["id"] == second["id"]


async def test_a_perfect_game(client: Client) -> None:
    done = await finish(client, await daily(client))
    assert done["status"] == "won"
    assert done["result"]["perfect"]
    assert done["result"]["path"] == answer(done)
    assert done["result"]["missed"] == []


async def test_losing_shows_what_was_missed(client: Client) -> None:
    done = await lose(client, await daily(client))
    assert done["status"] == "lost"
    assert done["result"]["missing"] == len(answer(done))
    assert done["result"]["missed"] == answer(done)
    late = await client.post(f"/api/games/{done['id']}/guesses", json={"unit": answer(done)[0]})
    assert late.json()["detail"]["code"] == "finished"


async def test_refusals_say_why_and_cost_nothing(client: Client) -> None:
    game = await daily(client)
    url = f"/api/games/{game['id']}/guesses"
    for unit, code in ((game["start"], "is_start"), (game["end"], "is_end"), ("XXX", "unknown")):
        reply = await client.post(url, json={"unit": unit})
        assert (reply.status_code, reply.json()["detail"]["code"]) == (422, code)
    assert (await ok(client.get(f"/api/games/{game['id']}")))["guesses"] == []


async def test_the_answer_never_leaks_before_the_end(client: Client) -> None:
    game = await daily(client)
    path = answer(game)
    seen = [game]
    for _ in range(3):
        seen.append(await ok(client.post(f"/api/games/{game['id']}/hints")))
    seen.append(await ok(client.post(f"/api/games/{game['id']}/guesses", json={"unit": path[0]})))
    for reply in seen:
        assert reply["result"] is None
        named = {g["unit"] for g in reply["guesses"]} | {reply["start"], reply["end"]}
        text = json.dumps({**reply, "guesses": [], "start": "", "end": "", "id": ""})
        assert not [u for u in path if u not in named and f'"{u}"' in text]


async def test_hints_come_in_order(client: Client) -> None:
    game = await daily(client)
    path, url = answer(game), f"/api/games/{game['id']}/hints"
    one, two, three = [await ok(client.post(url)) for _ in range(3)]
    shapes = packs()["world"].shapes
    assert one["hints"]["outlines"] == json.loads(json.dumps([shapes[path[0]]]))
    assert (len(two["hints"]["outlines"]), two["hints"]["initials"]) == (len(path), [])
    assert [i["en"] for i in three["hints"]["initials"]] == [
        initial(packs()["world"].units[u].names["en"], "en") for u in path
    ]
    assert three["guesses"] == []
    assert (await client.post(url)).status_code == 409


async def test_the_first_hint_does_not_move_on_by_itself(client: Client) -> None:
    game = await daily(client)
    await ok(client.post(f"/api/games/{game['id']}/hints"))
    after = await ok(
        client.post(f"/api/games/{game['id']}/guesses", json={"unit": answer(game)[0]})
    )
    assert after["hints"]["outlines"] == []


def test_initials_skip_the_arabic_article() -> None:
    assert [initial(n, "ar") for n in ("الأردن", "السعودية", "الجزائر", "ألمانيا")] == list("اسجا")
    assert initial("İspanya", "tr") == "İ"
    assert initial("Égypte", "fr") == "É"


async def test_a_route_can_be_sent_to_a_friend(new_client: NewClient) -> None:
    for _ in range(2):
        friend = await new_client()
        game = await ok(
            friend.post("/api/games", json={"mode": "shared", "start": "ESP", "end": "AUT"})
        )
        assert (game["start"], game["end"], game["limit"]) == ("ESP", "AUT", 6)
    bad = await friend.post("/api/games", json={"mode": "shared", "start": "ESP", "end": "JPN"})
    assert bad.json()["detail"]["code"] == "no_route"


async def test_other_people_cannot_touch_my_game(client: Client, new_client: NewClient) -> None:
    game = await daily(client)
    stranger = await new_client()
    assert (await stranger.get(f"/api/games/{game['id']}")).status_code == 401
    await daily(stranger)
    reply = await stranger.post(f"/api/games/{game['id']}/guesses", json={"unit": "FRA"})
    assert reply.status_code == 404


async def test_a_forged_cookie_is_ignored(client: Client) -> None:
    client.cookies.set("rahal_player", f"{uuid.uuid4()}.{'0' * 64}")
    assert (await client.get(f"/api/games/{uuid.uuid4()}")).status_code == 401


async def test_names_carry_both_languages(client: Client) -> None:
    rows = await ok(client.get("/api/maps/world/names?lang=ar"))
    usa = next(r for r in rows if r["id"] == "USA")
    assert (usa["name"], usa["en"]) == ("الولايات المتحدة", "United States")
    assert "أمريكا" in usa["also"]
    assert "USA" in usa["also"]


async def test_maps_waiting_for_a_decision_stay_hidden(client: Client) -> None:
    shown = {m["id"] for m in await ok(client.get("/api/maps?lang=en"))}
    assert shown == {"world", "egypt", "saudi", "iraq", "tunisia"}
    assert (await client.get("/api/maps/morocco/names?lang=ar")).status_code == 404


async def test_feedback_and_reminder(client: Client) -> None:
    await ok(client.post("/api/feedback", json={"message": "شكرا", "lang": "ar"}))
    reply = await client.get("/api/reminder.ics?lang=ar&at=20:30&url=http://localhost:8088/ar")
    assert "DTSTART:20270106T203000" in reply.text
    assert "رحّال" in reply.text


async def test_a_guess_is_answered_quickly(client: Client) -> None:
    game = await daily(client)
    began = time.perf_counter()
    await ok(client.post(f"/api/games/{game['id']}/guesses", json={"unit": answer(game)[0]}))
    assert time.perf_counter() - began < 0.5
