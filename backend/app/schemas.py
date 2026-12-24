"""What the API accepts and returns."""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

Lang = Literal["ar", "ur", "fa", "en", "es", "tr", "fr", "id"]


class NewGame(BaseModel):
    mode: Literal["daily", "shared"]
    map: str = "world"
    lang: Lang = "ar"
    start: str | None = None
    end: str | None = None
    blocked: list[str] = Field(default=[], max_length=300)
    hard: bool = False


class NewGuess(BaseModel):
    unit: str = Field(max_length=8)


class GuessOut(BaseModel):
    unit: str
    mark: str
    connected: bool


class HintsOut(BaseModel):
    used: int
    outlines: list[dict[str, Any]]
    initials: list[dict[str, str]]


class ResultOut(BaseModel):
    won: bool
    perfect: bool
    extra: int
    missing: int
    path: list[str]
    missed: list[str]
    seconds: int


class GameOut(BaseModel):
    """A game as its player may see it. The answer only appears once the game has ended."""

    id: uuid.UUID
    mode: str
    map: str
    day: date | None
    number: int | None
    start: str
    end: str
    blocked: list[str]
    limit: int | None
    hard: bool
    status: str
    guesses: list[GuessOut]
    hints: HintsOut
    result: ResultOut | None
    next_at: datetime | None


class NewFeedback(BaseModel):
    message: str = Field(min_length=3, max_length=4000)
    contact: str | None = Field(default=None, max_length=200)
    lang: Lang = "ar"


class NewEvent(BaseModel):
    name: Literal["visit", "share", "open_ranking", "open_challenge", "open_race"]
    lang: Lang = "ar"


class NewSession(BaseModel):
    access_token: str = Field(max_length=8000)


class Me(BaseModel):
    signed_in: bool
    games: int


class TransferOut(BaseModel):
    code: str
    expires_at: datetime


class TransferPreview(BaseModel):
    """How many games the code brings, and how many this device would lose."""

    theirs: int
    mine: int


class Bucket(BaseModel):
    """How many games ended one way. `key` is perfect, 0, 1, 2 … or failed."""

    key: str
    clean: int
    hinted: int


class StatsOut(BaseModel):
    played: int
    won: int
    streak: int
    best_streak: int
    perfect: int
    no_hints: int
    hints: int
    last_ten: list[bool]
    results: list[Bucket]


class Standing(BaseModel):
    """How the whole world did today, and where this player landed."""

    players: int
    results: list[Bucket]
    mine: str
    top_percent: int
