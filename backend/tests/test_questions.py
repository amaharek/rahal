"""Three questions a day (PRD R-42)."""

import json
import uuid
from datetime import date, timedelta

from app.config import settings
from app.packs import quiz

from .conftest import TODAY, Client, NewClient
from .helpers import ok, sign_in

URL = "/api/questions?lang=en&ages=adults"
KIDS = "/api/questions?lang=en&ages=kids"


async def send(client: Client, question: dict, city: str, day: str = TODAY) -> dict:
    return await ok(client.post(URL, json={"day": day, "question": question["id"], "city": city}))


def split(question: dict) -> tuple[str, list[str]]:
    """The right choice and the wrong ones. Old names are told apart by what they say."""
    bank = quiz().questions[question["id"]]
    right = bank.answer
    if bank.ask == "before":
        name = (quiz().cities[right].old or {})["en"]
        right = next(c["id"] for c in question["choices"] if c["name"] == name)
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
    assert after["answer"]["more"]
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
    assert bank.more["en"] not in sent
    assert bank.source not in sent


def day_asking(ask: str) -> tuple[str, int]:
    """The first day with such a question, and which of the three it is."""
    for number in range(1, 200):
        for i, question in enumerate(quiz().of_day(number, "adults")):
            if question.ask == ask:
                return f"{settings().first_day + timedelta(days=number - 1)}", i
    raise AssertionError(ask)


async def test_old_names_do_not_give_away_their_city(client: Client) -> None:
    day, i = day_asking("before")
    client.headers["x-test-day"] = f"{day}T12:00:00"
    question = (await ok(client.get(URL)))["questions"][i]
    city = quiz().cities[quiz().questions[question["id"]].answer]
    assert question["about"] == city.names["en"]
    assert {c["id"] for c in question["choices"]} == {"name-1", "name-2", "name-3", "name-4"}
    right, wrong = split(question)

    # A wrong old name says which city it does belong to.
    after = (await send(client, question, wrong[0], day))["questions"][i]
    said = next(c["name"] for c in question["choices"] if c["id"] == wrong[0])
    owner = next(c for c in quiz().cities.values() if c.old and c.old["en"] == said)
    assert after["tries"][0]["city"] == wrong[0]
    assert after["tries"][0]["name"] == owner.names["en"]
    assert after["answer"] is None
    # The city's own id is not a choice, and trying it costs nothing.
    sneaky = {"day": day, "question": question["id"], "city": city.id}
    assert (await client.post(URL, json=sneaky)).status_code == 422

    end = (await send(client, question, right, day))["questions"][i]
    assert end["answer"]["right"]
    assert end["answer"]["city"] == right
    assert end["answer"]["name"] == city.names["en"]
    assert len(end["tries"]) == 1


async def test_an_old_name_asks_for_its_city(client: Client) -> None:
    day, i = day_asking("was")
    client.headers["x-test-day"] = f"{day}T12:00:00"
    question = (await ok(client.get(URL)))["questions"][i]
    right, _ = split(question)
    assert question["about"] == (quiz().cities[right].old or {})["en"]
    assert (await send(client, question, right, day))["questions"][i]["answer"]["right"]


async def test_everyone_gets_the_same_questions(new_client: NewClient) -> None:
    a, b = await new_client(), await new_client()
    english, arabic = await ok(a.get(URL)), await ok(b.get("/api/questions?lang=ar&ages=adults"))
    for x, y in zip(english["questions"], arabic["questions"], strict=True):
        assert x["id"] == y["id"]
        assert [c["id"] for c in x["choices"]] == [c["id"] for c in y["choices"]]
        assert x["about"] != y["about"]


async def test_each_age_has_its_own_questions(new_client: NewClient) -> None:
    child, adult = await new_client(), await new_client()
    young, old = await ok(child.get(KIDS)), await ok(adult.get(URL))
    assert [q["id"] for q in young["questions"]] != [q["id"] for q in old["questions"]]
    assert all(quiz().questions[q["id"]].kids for q in young["questions"])
    first = young["questions"][0]
    right, _ = split(first)
    body = {"day": TODAY, "question": first["id"], "city": right}
    assert (await ok(child.post(KIDS, json=body)))["questions"][0]["answer"]["right"]
    # Nobody's age is guessed, and an adult can't be asked a child's question.
    assert (await child.get("/api/questions?lang=en")).status_code == 422
    if first["id"] not in {q["id"] for q in old["questions"]}:
        assert (await adult.post(URL, json=body)).status_code == 422


async def test_a_new_age_gives_no_new_tries_today(client: Client) -> None:
    # Looking is free: the age can still change before the first answer.
    await ok(client.get(KIDS))
    first = (await ok(client.get(URL)))["questions"][0]
    right, _ = split(first)
    begun = await send(client, first, right)
    assert await ok(client.get(KIDS)) == begun
    second = begun["questions"][1]
    right, _ = split(second)
    body = {"day": TODAY, "question": second["id"], "city": right}
    assert (await ok(client.post(KIDS, json=body)))["questions"][1]["answer"]["right"]
    # Tomorrow the new age counts.
    client.headers["x-test-day"] = "2027-01-07T12:00:00"
    tomorrow = await ok(client.get(KIDS))
    chosen = quiz().of_day((date(2027, 1, 7) - settings().first_day).days + 1, "kids")
    assert [q["id"] for q in tomorrow["questions"]] == [q.id for q in chosen]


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
