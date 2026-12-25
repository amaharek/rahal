"""Races, over real connections to a real server, because dropping one is half the point."""

import asyncio
import contextlib
import json
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import timedelta
from typing import Any

import httpx
import pytest
import uvicorn
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import ConnectionClosed

from app import live, races
from app.main import app

from .helpers import answer, lose, ok

NAMES = ["Amal", "Badr", "Celia", "Dina", "Emre", "Farah", "Galih", "Hugo", "Iman"]


class Racer:
    """One person with a browser: requests, and a live connection that can drop."""

    def __init__(self, url: str, name: str) -> None:
        self.http = httpx.AsyncClient(base_url=url)
        self.name = name
        self.state: dict[str, Any] = {}
        self.raw = ""
        self.socket: ClientConnection | None = None
        self.reader: asyncio.Task[None] | None = None
        self.news = asyncio.Condition()
        self.code = ""

    async def connect(self, code: str) -> None:
        self.code = code
        url = str(self.http.base_url).replace("http", "ws") + f"/api/rooms/{code}/live"
        cookie = f"rahal_player={self.http.cookies.get('rahal_player')}"
        self.socket = await connect(url, additional_headers={"Cookie": cookie})
        self.reader = asyncio.create_task(self._read(self.socket))

    async def _read(self, socket: ClientConnection) -> None:
        with contextlib.suppress(ConnectionClosed):
            async for message in socket:
                async with self.news:
                    self.raw, self.state = str(message), json.loads(message)
                    self.news.notify_all()

    async def until(self, found: Callable[[dict[str, Any]], Any], seconds: float = 6) -> Any:
        async with asyncio.timeout(seconds), self.news:
            await self.news.wait_for(lambda: self.state and found(self.state))
        return self.state

    async def drop(self) -> None:
        """Loses the connection without a goodbye, like a phone in a tunnel."""
        assert self.socket
        self.socket.transport.abort()

    async def post(self, path: str, body: Any = None) -> Any:
        return await ok(self.http.post(path, json=body))

    async def join(self, code: str) -> None:
        await self.post(f"/api/rooms/{code}/seat")
        await self.connect(code)

    async def game(self) -> Any:
        return await self.post(f"/api/rooms/{self.code}/game")

    def me(self, state: dict[str, Any]) -> dict[str, Any]:
        return next(p for p in state["players"] if p["number"] == state["you"])


def someone(state: dict[str, Any], name: str) -> dict[str, Any]:
    return next(p for p in state["players"] if p["nickname"] == name)


NewRacer = Callable[[], Awaitable[Racer]]


@pytest.fixture
async def racer(database: None, monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[NewRacer]:
    monkeypatch.setattr(races, "COUNTDOWN", timedelta(seconds=0.4))
    config = uvicorn.Config(app, port=0, log_level="warning", timeout_graceful_shutdown=1)
    server = uvicorn.Server(config)
    task = asyncio.create_task(server.serve())
    while not server.started:  # noqa: ASYNC110 (it has no event to wait for)
        await asyncio.sleep(0.01)
    port = server.servers[0].sockets[0].getsockname()[1]
    everyone: list[Racer] = []

    async def make() -> Racer:
        r = Racer(f"http://127.0.0.1:{port}", NAMES[len(everyone)])
        everyone.append(r)
        # An island, so a flag in the room never looks like a leaked answer.
        await ok(r.http.put("/api/profile", json={"nickname": r.name, "country": "JPN"}))
        return r

    yield make
    for r in everyone:
        if r.socket:
            await r.socket.close()
        await r.http.aclose()
    server.should_exit = True
    await task


async def open_room(racer: NewRacer, players: int, **settings: Any) -> list[Racer]:
    everyone = [await racer() for _ in range(players)]
    host = everyone[0]
    room = await host.post("/api/rooms", {"map": "world", **settings})
    await host.connect(room["code"])
    for guest in everyone[1:]:
        await guest.join(room["code"])
    await host.until(lambda s: sum(p["online"] for p in s["players"]) == players)
    return everyone


async def begin(everyone: list[Racer], race: int = 1) -> list[dict[str, Any]]:
    host = everyone[0]
    await host.post(f"/api/rooms/{host.code}/race")
    for r in everyone:
        await r.until(lambda s: s["race"] == race and s["phase"] == "racing")
    return [await r.game() for r in everyone]


async def test_a_race_from_lobby_to_rematch(
    racer: NewRacer, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Long enough to try to peek, even on a busy machine.
    monkeypatch.setattr(races, "COUNTDOWN", timedelta(seconds=2))
    a, b, c = everyone = await open_room(racer, 3)
    await a.post(f"/api/rooms/{a.code}/race")
    state = await b.until(lambda s: s["phase"] == "countdown")
    # Nobody can peek at the route during the countdown.
    assert 0 < state["starts_in"] <= 2000
    assert state["answer"] is None
    early = await b.http.post(f"/api/rooms/{a.code}/game")
    assert early.json()["detail"]["code"] == "not_started"
    for r in everyone:
        await r.until(lambda s: s["phase"] == "racing")
    games = [await r.game() for r in everyone]
    assert len({(g["start"], g["end"], tuple(g["blocked"])) for g in games}) == 1
    # The others see each mark as it lands, and never a name.
    path = answer(games[0])
    await b.post(f"/api/games/{games[1]['id']}/guesses", {"unit": path[0]})
    state = await a.until(lambda s: someone(s, "Badr")["marks"])
    assert someone(state, "Badr")["marks"] == ["on_track"]
    assert path[0] not in a.raw
    assert games[0]["end"] not in a.raw
    # First to connect wins, and the others may finish.
    for unit in path[1:]:
        await b.post(f"/api/games/{games[1]['id']}/guesses", {"unit": unit})
    state = await a.until(lambda s: someone(s, "Badr")["place"] == 1)
    assert state["phase"] == "racing"
    assert path[-1] not in a.raw
    for unit in path:
        await a.post(f"/api/games/{games[0]['id']}/guesses", {"unit": unit})
    await lose(c.http, games[2])
    state = await c.until(lambda s: s["phase"] == "over")
    assert [(p["nickname"], p["place"], p["wins"]) for p in state["players"]] == [
        ("Amal", 2, 0),
        ("Badr", 1, 1),
        ("Celia", None, 0),
    ]
    assert someone(state, "Badr")["route"] == path
    assert len(state["answer"]["path"]) == len(path)
    # A rematch is a new route for the same people.
    await begin(everyone, race=2)
    # Races stay out of the daily stats (R-36).
    assert (await ok(a.http.get("/api/stats")))["played"] == 0


async def test_eight_players_and_one_who_drops_and_returns(
    racer: NewRacer, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(live, "BEAT", 0.2)
    everyone = await open_room(racer, 8)
    ninth = await racer()
    full = await ninth.http.post(f"/api/rooms/{everyone[0].code}/seat")
    assert full.json()["detail"]["code"] == "room_full"
    games = await begin(everyone)
    path = answer(games[0])
    unlucky = everyone[5]
    await unlucky.post(f"/api/games/{games[5]['id']}/guesses", {"unit": path[0]})
    await unlucky.drop()
    await everyone[0].until(lambda s: not someone(s, "Farah")["online"])
    await unlucky.connect(everyone[0].code)
    state = await everyone[0].until(lambda s: someone(s, "Farah")["online"])
    assert someone(state, "Farah")["marks"] == ["on_track"]
    back = await unlucky.game()
    assert [g["unit"] for g in back["guesses"]] == path[:1]
    # They pick up where they were, and win.
    for unit in path[1:]:
        await unlucky.post(f"/api/games/{games[5]['id']}/guesses", {"unit": unit})
    others = [(r, g) for r, g in zip(everyone, games, strict=True) if r is not unlucky]
    await asyncio.gather(*(finish_all(r, g, path) for r, g in others))
    state = await everyone[7].until(lambda s: s["phase"] == "over")
    assert someone(state, "Farah")["place"] == 1
    assert sorted(p["place"] for p in state["players"]) == list(range(1, 9))


async def finish_all(racer: Racer, game: dict[str, Any], path: list[str]) -> None:
    for unit in path:
        await racer.post(f"/api/games/{game['id']}/guesses", {"unit": unit})


async def test_someone_who_stays_away_is_out_and_the_race_goes_on(
    racer: NewRacer, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(live, "BEAT", 0.2)
    a, b = everyone = await open_room(racer, 2)
    games = await begin(everyone)
    monkeypatch.setattr(races, "SILENT", timedelta(seconds=0.8))
    monkeypatch.setattr(races, "RETURN", timedelta(seconds=0.8))
    await b.drop()
    await finish_all(a, games[0], answer(games[0]))
    state = await a.until(lambda s: s["phase"] == "over")
    assert someone(state, "Badr")["status"] == "lost"
    # They can still come in again for the next race.
    await b.join(a.code)
    await b.until(lambda s: s["you"] == 2)


async def test_the_room_carries_on_without_its_host(racer: NewRacer) -> None:
    a, b, c = everyone = await open_room(racer, 3)
    refused = await b.http.post(f"/api/rooms/{a.code}/race")
    assert refused.json()["detail"]["code"] == "not_host"
    games = await begin(everyone)
    assert (await a.http.delete(f"/api/rooms/{a.code}/seat")).status_code == 204
    await b.until(lambda s: s["host"] == 2)
    for r, game in ((b, games[1]), (c, games[2])):
        await finish_all(r, game, answer(game))
    await c.until(lambda s: s["phase"] == "over")
    await b.post(f"/api/rooms/{a.code}/race")
    state = await c.until(lambda s: s["race"] == 2)
    assert [p["nickname"] for p in state["players"]] == ["Badr", "Celia"]


async def test_time_runs_out(racer: NewRacer, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(races, "LENGTH", timedelta(seconds=1))
    a, b = everyone = await open_room(racer, 2)
    games = await begin(everyone)
    path = answer(games[0])
    state = await a.until(lambda s: s["phase"] == "over")
    assert [p["status"] for p in state["players"]] == ["lost", "lost"]
    late = await b.http.post(f"/api/games/{games[1]['id']}/guesses", json={"unit": path[0]})
    assert late.json()["detail"]["code"] == "finished"
    assert (await b.game())["result"]["won"] is False


async def test_settings_and_refusals(racer: NewRacer) -> None:
    a, b = everyone = await open_room(racer, 2, hints=False)
    guest = httpx.AsyncClient(base_url=a.http.base_url)
    await ok(guest.post("/api/games", json={"mode": "practice"}))
    nameless = await guest.post(f"/api/rooms/{a.code}/seat")
    assert nameless.json()["detail"]["code"] == "need_nickname"
    # Anyone with the link sees who is there before joining.
    seen = await ok(guest.get(f"/api/rooms/{a.code.lower()}"))
    assert (seen["you"], len(seen["players"])) == (None, 2)
    await guest.aclose()
    egypt = {"map": "egypt", "extra": "none", "hard": True, "hints": True}
    assert (await b.http.put(f"/api/rooms/{a.code}", json=egypt)).status_code == 403
    await ok(a.http.put(f"/api/rooms/{a.code}", json=egypt))
    await b.until(lambda s: s["settings"]["map"] == "egypt")
    games = await begin(everyone)
    assert (games[0]["map"], games[0]["hard"]) == ("egypt", True)
    assert games[0]["limit"] == len(answer(games[0]))
    await b.post(f"/api/games/{games[1]['id']}/hints")
    await a.until(lambda s: someone(s, "Badr")["hints"] == 1)
    busy = await a.http.put(f"/api/rooms/{a.code}", json=egypt)
    assert busy.json()["detail"]["code"] == "race_on"


async def test_hints_are_off_unless_the_host_allows_them(racer: NewRacer) -> None:
    a, b = everyone = await open_room(racer, 2)
    games = await begin(everyone)
    refused = await a.http.post(f"/api/games/{games[0]['id']}/hints")
    assert refused.json()["detail"]["code"] == "no_hints"
    await b.http.delete(f"/api/rooms/{a.code}/seat")
    await finish_all(a, games[0], answer(games[0]))
    await a.until(lambda s: s["phase"] == "over")
    alone = await a.http.post(f"/api/rooms/{a.code}/race")
    assert alone.json()["detail"]["code"] == "too_few_players"


async def test_live_updates_are_only_for_our_own_pages(racer: NewRacer) -> None:
    a = (await open_room(racer, 1))[0]
    url = str(a.http.base_url).replace("http", "ws") + f"/api/rooms/{a.code}/live"
    with pytest.raises(Exception, match="403"):
        async with connect(url, origin="https://elsewhere.example"):  # type: ignore[arg-type]
            pass
    async with connect(url.replace(a.code, "NOROOM")) as socket:
        with pytest.raises(ConnectionClosed) as closed:
            await socket.recv()
        assert closed.value.rcvd and closed.value.rcvd.code == 4404


async def test_an_app_shows_its_key_when_it_connects(racer: NewRacer) -> None:
    a = (await open_room(racer, 1))[0]
    url = str(a.http.base_url).replace("http", "ws") + f"/api/rooms/{a.code}/live"
    key = a.http.cookies["rahal_player"]
    for protocols, known in [(["rahal", key], True), (["rahal"], False), (["other", key], False)]:
        app_page: Any = {"origin": "https://localhost", "subprotocols": protocols}
        async with connect(url, **app_page) as socket:
            assert (json.loads(await socket.recv())["you"] is not None) == known
            assert socket.subprotocol == ("rahal" if protocols[0] == "rahal" else None)
