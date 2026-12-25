from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import text

from .db import Db
from .live import hub
from .packs import packs
from .routers import account, archive, bonus, extras, games, maps, rooms, social


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    async with hub.running():
        yield


app = FastAPI(
    title="Rahal", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json"
)
for part in (maps, games, archive, bonus, account, social, rooms, extras):
    app.include_router(part.router)


@app.get("/api/health")
async def health(db: Db) -> dict[str, object]:
    await db.execute(text("select 1"))
    return {"ok": True, "maps": len(packs())}
