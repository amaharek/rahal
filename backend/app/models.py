"""Database tables."""

import uuid
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, TIMESTAMP
from sqlalchemy.orm import Mapped, mapped_column

from rahal_engine import Ages

from .db import Base


def now() -> datetime:
    return datetime.now(UTC)


class Player(Base):
    """Someone who plays. Guests have no `user_id`; it is set when they sign in."""

    __tablename__ = "players"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(unique=True)
    nickname: Mapped[str | None] = mapped_column(String(20))
    # The country whose flag they show, and once ranked, the one they represent.
    country: Mapped[str | None] = mapped_column(String(3))
    country_since: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    ranked: Mapped[bool] = mapped_column(default=False, server_default=text("false"))
    hidden: Mapped[bool] = mapped_column(default=False, server_default=text("false"))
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
        Index("one_try_per_challenge", "challenge", "player_id", unique=True),
        Index("one_try_per_race", "room", "race", "player_id", unique=True),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    mode: Mapped[str] = mapped_column(String(12))
    map_id: Mapped[str] = mapped_column(String(24))
    day: Mapped[date | None]
    challenge: Mapped[str | None] = mapped_column(ForeignKey("challenges.code"))
    room: Mapped[str | None] = mapped_column(ForeignKey("rooms.code"))
    race: Mapped[int | None]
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


class QuestionDay(Base):
    """The questions of one day and the cities to choose from, saved like a planned route."""

    __tablename__ = "question_days"

    day: Mapped[date] = mapped_column(primary_key=True)
    # "kids", "teens" or "adults". Each has questions of its own.
    ages: Mapped[Ages] = mapped_column(String(8), primary_key=True)
    # [{"id": "saladin-born", "choices": ["tikrit", …]}, …]
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)


class QuestionTries(Base):
    """What a player answered on one day: the cities they tried, in order, for each question."""

    __tablename__ = "question_tries"

    player_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("players.id", ondelete="CASCADE"), primary_key=True
    )
    day: Mapped[date] = mapped_column(primary_key=True)
    # Whose questions these are. It stays for the day, or a new age would mean new tries.
    ages: Mapped[Ages] = mapped_column(String(8))
    tries: Mapped[dict[str, list[str]]] = mapped_column(JSONB, default=dict)
    started_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)
    finished_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))


class Challenge(Base):
    """A route with its settings, shared with friends by link (R-35)."""

    __tablename__ = "challenges"

    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    map_id: Mapped[str] = mapped_column(String(24))
    start: Mapped[str] = mapped_column(String(8))
    end: Mapped[str] = mapped_column(String(8))
    blocked: Mapped[list[str]] = mapped_column(JSONB, default=list)
    limit: Mapped[int | None]
    hard: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


class Room(Base):
    """A private room for live races, with the settings for its next race (R-36)."""

    __tablename__ = "rooms"

    code: Mapped[str] = mapped_column(String(6), primary_key=True)
    host_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("players.id"))
    map_id: Mapped[str] = mapped_column(String(24))
    continent: Mapped[str | None] = mapped_column(String(16))
    extra: Mapped[str] = mapped_column(String(10))
    hard: Mapped[bool]
    hints: Mapped[bool]
    # Races so far, and how many of them already have their winner counted.
    race: Mapped[int] = mapped_column(default=0)
    scored: Mapped[int] = mapped_column(default=0)
    starts_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


class Seat(Base):
    """A player in a room."""

    __tablename__ = "seats"

    room: Mapped[str] = mapped_column(
        ForeignKey("rooms.code", ondelete="CASCADE"), primary_key=True
    )
    player_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("players.id", ondelete="CASCADE"), primary_key=True
    )
    # What the others know a player by. Player ids stay on the server.
    number: Mapped[int]
    wins: Mapped[int] = mapped_column(default=0)
    left: Mapped[bool] = mapped_column(default=False)
    # Kept fresh for as long as they are connected.
    seen_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


class Standing(Base):
    """Points a player has in one ranking (R-30 to R-32).

    `period` is a day ("d:2026-12-25"), a week ("w:2026-12-21") or "all". `scope` is "*" for the
    whole world or a country. Each result is added to six rows, so that showing a ranking never
    has to add anything up. A hidden player's scopes start with "!", which no ranking reads.
    """

    __tablename__ = "standings"
    __table_args__ = (
        Index("best_first", "period", "scope", text("points desc"), "seconds", "player_id"),
    )

    period: Mapped[str] = mapped_column(String(12), primary_key=True)
    scope: Mapped[str] = mapped_column(String(4), primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("players.id", ondelete="CASCADE"), primary_key=True
    )
    points: Mapped[int]
    seconds: Mapped[int]


class Report(Base):
    """One player reported another. The reporter stops seeing them at once (R-34)."""

    __tablename__ = "reports"

    reporter_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("players.id", ondelete="CASCADE"), primary_key=True
    )
    player_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("players.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), default=now)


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
