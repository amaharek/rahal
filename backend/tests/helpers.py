import time
import uuid
from typing import Any

import httpx
import jwt

from app.config import settings
from app.packs import packs
from rahal_engine import Route


async def ok(call: Any) -> Any:
    response: httpx.Response = await call
    assert response.status_code < 300, response.text
    return response.json() if response.content else None


def answer(game: dict[str, Any]) -> list[str]:
    """The shortest answer, worked out from the start and end like a very good player would."""
    pack = packs()[game["map"]]
    return Route(pack, game["start"], game["end"], frozenset(game["blocked"])).best_path()


async def finish(client: httpx.AsyncClient, game: dict[str, Any], extra: int = 0) -> dict[str, Any]:
    """Wins a game with `extra` wasted guesses."""
    path = answer(game)
    wasted = [u for u in ("ISL", "JPN", "MLT", "FJI", "CUB") if u not in game["blocked"]][:extra]
    for unit in [*wasted, *path]:
        game = await ok(client.post(f"/api/games/{game['id']}/guesses", json={"unit": unit}))
    return game


async def lose(client: httpx.AsyncClient, game: dict[str, Any]) -> dict[str, Any]:
    units = packs()["world"].units.values()
    islands = [u.id for u in units if not u.endpoint and u.coast]
    skip = {*answer(game), game["start"], game["end"]}
    for unit in [u for u in islands if u not in skip][: game["limit"]]:
        game = await ok(client.post(f"/api/games/{game['id']}/guesses", json={"unit": unit}))
    return game


def token(user: uuid.UUID, **claims: object) -> str:
    body = {"sub": str(user), "aud": "authenticated", "exp": time.time() + 60, **claims}
    return jwt.encode(body, settings().jwt_secret, algorithm="HS256")


async def sign_in(client: httpx.AsyncClient, user: uuid.UUID) -> dict:
    return await ok(client.post("/api/session", json={"access_token": token(user)}))
