from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import settings
from .db import Db
from .live import hub
from .packs import packs
from .players import KEY_HEADER
from .routers import (
    account,
    applinks,
    archive,
    bonus,
    extras,
    games,
    maps,
    questions,
    rooms,
    social,
)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    async with hub.running():
        yield


app = FastAPI(
    title="Rahal", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json"
)
# The phone apps' pages have another address, so their requests need permission. No cookies.
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(settings().origins),
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Test-Day"],
    expose_headers=[KEY_HEADER],
    max_age=600,
)
for part in (maps, games, archive, bonus, questions, account, social, rooms, extras, applinks):
    app.include_router(part.router)


@app.get("/api/health")
async def health(db: Db) -> dict[str, object]:
    await db.execute(text("select 1"))
    return {"ok": True, "maps": len(packs())}
