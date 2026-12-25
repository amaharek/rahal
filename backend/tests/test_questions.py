"""Three questions a day (PRD R-42)."""

import json
import uuid

from app.packs import quiz

from .conftest import TODAY, Client, NewClient
from .helpers import ok, sign_in

URL = "/api/questions?lang=en"


async def send(client: Client, question: dict, city: str, day: str = TODAY) -> dict:
    return await ok(client.post(URL, json={"day": day, "question": question["id"], "city": city}))


def split(question: dict) -> tuple[str, list[str]]:
    """The right city and the wrong ones."""
    right = quiz().questions[question["id"]].answer
    return right, [c["id"] for c in question["choices"] if c["id"] != right]


async def test_a_day_of_questions(client: Client) -> None:
    today = await ok(client.get(URL))
    assert len(today["questions"]) == 3
    assert not today["done"]
    assert today["next_at"] == "2027-01-07T00:00:00Z"
    first, second, third = today["questions"]

    # Right first time.
    right, _ = split(first)
    after = (await send(client, first, right))["questions"][0]
    assert after["answer"]["right"]
    assert after["answer"]["city"] == right
    assert after["answer"]["fact"]
    assert after["tries"] == []

    # Right the second time: the first try says how far off it was, and which way.
    right, wrong = split(second)
    after = (await send(client, second, wrong[0]))["questions"][1]
    assert after["answer"] is None
    assert after["tries"][0]["city"] == wrong[0]
    assert after["tries"][0]["km"] > 0
    assert 0 <= after["tries"][0]["way"] < 360
    assert (await send(client, second, right))["questions"][1]["answer"]["right"]

    # Two wrong tries, and the answer appears.
    right, wrong = split(third)
    await send(client, third, wrong[0])
    end = await send(client, third, wrong[1])
    assert end["done"]
    assert not end["questions"][2]["answer"]["right"]
    assert end["questions"][2]["answer"]["city"] == right
    late = {"day": TODAY, "question": third["id"], "city": right}
    assert (await client.post(URL, json=late)).json()["detail"]["code"] == "finished"
    # Coming back shows the same thing.
    assert await ok(client.get(URL)) == end


async def test_the_answer_stays_on_the_server(client: Client) -> None:
    today = await ok(client.get(URL))
    assert all(q["answer"] is None for q in today["questions"])
    first = today["questions"][0]
    _, wrong = split(first)
    after = await send(client, first, wrong[0])
    bank = quiz().questions[first["id"]]
    sent = json.dumps(after, ensure_ascii=False)
    assert bank.fact["en"] not in sent
    assert bank.source not in sent


async def test_everyone_gets_the_same_questions(new_client: NewClient) -> None:
    a, b = await new_client(), await new_client()
    english, arabic = await ok(a.get(URL)), await ok(b.get("/api/questions?lang=ar"))
    for x, y in zip(english["questions"], arabic["questions"], strict=True):
        assert x["id"] == y["id"]
        assert [c["id"] for c in x["choices"]] == [c["id"] for c in y["choices"]]
        assert x["about"] != y["about"]


async def test_a_lost_reply_can_be_asked_for_again(client: Client) -> None:
    first = (await ok(client.get(URL)))["questions"][0]
    _, wrong = split(first)
    once = await send(client, first, wrong[0])
    assert await send(client, first, wrong[0]) == once


async def test_made_up_answers_are_refused(client: Client) -> None:
    first = (await ok(client.get(URL)))["questions"][0]
    offered = {c["id"] for c in first["choices"]}
    other = next(c for c in quiz().cities if c not in offered)
    for body, status in (
        ({"day": TODAY, "question": first["id"], "city": other}, 422),
        ({"day": TODAY, "question": "atlantis", "city": other}, 422),
        ({"day": "2027-01-07", "question": first["id"], "city": other}, 404),
        ({"day": "2027-01-04", "question": first["id"], "city": other}, 404),
    ):
        assert (await client.post(URL, json=body)).status_code == status, body


async def test_midnight_leaves_an_hour_to_finish(client: Client) -> None:
    first = (await ok(client.get(URL)))["questions"][0]
    right, _ = split(first)
    client.headers["x-test-day"] = "2027-01-07T00:30:00"
    assert (await send(client, first, right))["questions"][0]["answer"]["right"]
    client.headers["x-test-day"] = "2027-01-07T01:30:00"
    late = {"day": TODAY, "question": first["id"], "city": right}
    assert (await client.post(URL, json=late)).status_code == 404


async def test_answers_come_along_when_signing_in(new_client: NewClient) -> None:
    account, guest, user = await new_client(), await new_client(), uuid.uuid4()
    await sign_in(account, user)
    first = (await ok(guest.get(URL)))["questions"][0]
    right, _ = split(first)
    await send(guest, first, right)
    await sign_in(guest, user)
    assert (await ok(guest.get(URL)))["questions"][0]["answer"]["right"]
    assert (await ok(account.get(URL)))["questions"][0]["answer"]["right"]
