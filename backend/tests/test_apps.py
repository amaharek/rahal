"""The phone apps: the same API, with a key in a header where browsers have a cookie."""

import uuid

import pytest

from app.config import settings

from .conftest import Client, NewClient
from .helpers import finish, ok, sign_in, token

ANDROID = "https://localhost"
IPHONE = "capacitor://localhost"
KEY = "x-rahal-player"


def as_app(client: Client, key: str | None = None, origin: str = ANDROID) -> None:
    client.headers["origin"] = origin
    if key:
        client.headers["authorization"] = f"Bearer {key}"


@pytest.mark.parametrize("origin", [ANDROID, IPHONE])
async def test_an_app_plays_with_a_key_and_no_cookie(client: Client, origin: str) -> None:
    as_app(client, origin=origin)
    reply = await client.post("/api/games", json={"mode": "daily", "map": "world"})
    assert "set-cookie" not in reply.headers
    assert reply.headers["access-control-allow-origin"] == origin
    assert KEY in reply.headers["access-control-expose-headers"].lower()
    as_app(client, reply.headers[KEY], origin)
    game = await finish(client, reply.json())
    assert game["status"] == "won"
    assert (await ok(client.get("/api/me")))["games"] == 1


async def test_the_website_never_shows_its_key_to_scripts(client: Client) -> None:
    for origin in (None, "http://rahal.test", "https://elsewhere.example"):
        if origin:
            client.headers["origin"] = origin
        client.cookies.clear()
        reply = await client.post("/api/games", json={"mode": "daily", "map": "world"})
        assert KEY not in reply.headers
        assert "httponly" in reply.headers["set-cookie"].lower()
        assert "access-control-allow-origin" not in reply.headers


async def test_an_account_moves_between_the_website_and_an_app(new_client: NewClient) -> None:
    user = uuid.uuid4()
    web, phone = await new_client(), await new_client()
    await finish(web, await ok(web.post("/api/games", json={"mode": "daily", "map": "world"})))
    await sign_in(web, user)
    as_app(phone)
    guest = await phone.post("/api/games", json={"mode": "practice", "map": "world"})
    as_app(phone, guest.headers[KEY])
    await sign_in(phone, user)
    reply = await phone.post("/api/session", json={"access_token": token(user)})
    assert reply.headers[KEY] != guest.headers[KEY]
    as_app(phone, reply.headers[KEY])
    assert (await ok(phone.get("/api/stats")))["played"] == 1

    # Signing out tells the app to drop its key.
    assert (await phone.delete("/api/session")).headers[KEY] == ""


async def test_a_made_up_key_is_nobody(client: Client) -> None:
    for key in ("", "nonsense", f"{uuid.uuid4()}.{'0' * 64}"):
        as_app(client, key or " ")
        assert (await client.post("/api/transfer/ABCDEFGH", json={})).status_code == 404
        assert (await ok(client.get("/api/me")))["signed_in"] is False


async def test_links_open_the_app_only_once_the_stores_know_it(
    client: Client, monkeypatch: pytest.MonkeyPatch
) -> None:
    files = "/.well-known/assetlinks.json", "/.well-known/apple-app-site-association"
    for file in files:
        assert (await client.get(file)).status_code == 404
    monkeypatch.setattr(settings(), "android_certs", "AA:BB,CC:DD")
    monkeypatch.setattr(settings(), "apple_team", "TEAM123456")
    [android] = await ok(client.get(files[0]))
    assert android["target"]["sha256_cert_fingerprints"] == ["AA:BB", "CC:DD"]
    [iphone] = (await ok(client.get(files[1])))["applinks"]["details"]
    assert iphone["appIDs"] == ["TEAM123456.app.rahal.game"]
    assert {"/": "/c/*"} in iphone["components"]
