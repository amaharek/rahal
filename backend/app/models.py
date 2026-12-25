"""Database tables."""

import uuid
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, TIMESTAMP
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def now() -> datetime:
    return datetime.now(UTC)


class Player(Base):
    """Someone who plays. Guests have no `user_id`; it is set when they sign in."""

    __tablename__ = "players"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(unique=True)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


class PlannedRoute(Base):
    """A shared route, saved the first time it is needed so later map fixes can't change it."""

    __tablename__ = "planned_routes"

    kind: Mapped[str] = mapped_column(String(12), primary_key=True)
    map_id: Mapped[str] = mapped_column(String(24), primary_key=True)
    day: Mapped[date] = mapped_column(primary_key=True)
    start: Mapped[str] = mapped_column(String(8))
    end: Mapped[str] = mapped_column(String(8))
    blocked: Mapped[list[str]] = mapped_column(JSONB, default=list)
    # The Weekly Challenge's special rule.
    rule: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))


class Game(Base):
    __tablename__ = "games"
    __table_args__ = (
        # One try each at a shared route. Practice and links have no day, so no limit.
        Index(
            "one_try",
            "player_id",
            "mode",
            "map_id",
            "day",
            unique=True,
            postgresql_where=text("day is not null"),
        ),
        Index("games_by_day", "mode", "map_id", "day", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    mode: Mapped[str] = mapped_column(String(12))
    map_id: Mapped[str] = mapped_column(String(24))
    day: Mapped[date | None]
    start: Mapped[str] = mapped_column(String(8))
    end: Mapped[str] = mapped_column(String(8))
    blocked: Mapped[list[str]] = mapped_column(JSONB, default=list)
    rule: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    limit: Mapped[int | None]
    lang: Mapped[str] = mapped_column(String(2))
    guesses: Mapped[list[dict[str, str]]] = mapped_column(JSONB, default=list)
    hard: Mapped[bool] = mapped_column(default=False, server_default=text("false"))
    hints: Mapped[int] = mapped_column(default=0)
    hinted: Mapped[str | None] = mapped_column(String(8))
    status: Mapped[str] = mapped_column(String(8), default="playing")
    perfect: Mapped[bool] = mapped_column(default=False)
    extra: Mapped[int | None]
    missing: Mapped[int | None]
    started_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)
    finished_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))


class Feedback(Base):
    __tablename__ = "feedback"

    id: Mapped[int] = mapped_column(primary_key=True)
    message: Mapped[str] = mapped_column(Text)
    contact: Mapped[str | None] = mapped_column(String(200))
    lang: Mapped[str] = mapped_column(String(2))
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


class Event(Base):
    """What people use, counted only for players who agreed to it (R-40)."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(40))
    lang: Mapped[str] = mapped_column(String(2))
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


class Transfer(Base):
    """A short-lived code that moves a guest's stats to another device."""

    __tablename__ = "transfers"

    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True))
