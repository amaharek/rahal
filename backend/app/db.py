from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from .config import settings

engine = create_async_engine(settings().database_url, pool_size=20, max_overflow=20)
Session = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def _session() -> AsyncIterator[AsyncSession]:
    """One transaction per request: saved when the request works, undone when it doesn't."""
    async with Session() as session, session.begin():
        yield session


# scope="function" commits before the answer is sent, so the next request sees the change.
Db = Annotated[AsyncSession, Depends(_session, scope="function")]
