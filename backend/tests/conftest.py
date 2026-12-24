"""API tests run against a real Postgres. Each parallel worker gets a database of its own."""

import os
from collections.abc import AsyncIterator, Awaitable, Callable
from pathlib import Path

import asyncpg
import pytest

WORKER = os.environ.get("PYTEST_XDIST_WORKER", "main")
SERVER = os.environ.get("RAHAL_TEST_SERVER", "postgres:postgres@localhost:5434")
NAME = f"test_{WORKER}"
os.environ["RAHAL_DATABASE_URL"] = f"postgresql+asyncpg://{SERVER}/{NAME}"
os.environ["RAHAL_ALLOW_TEST_CLOCK"] = "true"
os.environ["RAHAL_JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256"

import httpx
from alembic.config import Config

from alembic import command
from app.db import engine
from app.main import app

TODAY = "2027-01-06"
Client = httpx.AsyncClient
NewClient = Callable[[], Awaitable[Client]]


@pytest.fixture(scope="session")
def database() -> None:
    import asyncio

    async def recreate() -> None:
        admin = await asyncpg.connect(f"postgresql://{SERVER}/postgres")
        await admin.execute(f'drop database if exists "{NAME}" with (force)')
        await admin.execute(f'create database "{NAME}"')
        await admin.close()

    asyncio.run(recreate())
    config = Config(Path(__file__).parents[1] / "alembic.ini")
    config.set_main_option("script_location", str(Path(__file__).parents[1] / "alembic"))
    # The same migrations that a real install runs.
    command.upgrade(config, "head")


@pytest.fixture
async def new_client(database: None) -> AsyncIterator[NewClient]:
    """Makes browsers: each has its own cookies, so each is a different person."""
    clients: list[Client] = []

    async def make() -> Client:
        client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://rahal.test",
            headers={"x-test-day": TODAY},
        )
        clients.append(client)
        return client

    yield make
    for c in clients:
        await c.aclose()
    await engine.dispose()


@pytest.fixture
async def client(new_client: NewClient) -> Client:
    return await new_client()
