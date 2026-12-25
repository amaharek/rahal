"""What the API accepts and returns."""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Lang = Literal["ar", "ur", "fa", "en", "es", "tr", "fr", "id"]


class Asked(BaseModel):
    """What a browser may send. Anything extra, such as made-up points, is refused (D-07)."""

    model_config = ConfigDict(extra="forbid")


class NewGame(Asked):
    """Which game to open. Only practice uses everything; a daily needs just the map."""

    mode: Literal["daily", "shared", "practice", "archive", "weekly", "challenge", "race"]
    map: str = "world"
    lang: Lang = "ar"
    start: str | None = None
    end: str | None = None
    blocked: list[str] = Field(default=[], max_length=300)
    hard: bool = False
    day: date | None = None
    continent: str | None = None
    extra: Literal["default", "none", "unlimited"] = "default"
    challenge: str | None = None


class Rule(BaseModel):
    kind: str
    unit: str | None


class NewGuess(Asked):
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
    rule: Rule | None
    challenge: str | None
    limit: int | None
    hard: bool
    status: str
    guesses: list[GuessOut]
    hints: HintsOut
    result: ResultOut | None
    next_at: datetime | None


class NewFeedback(Asked):
    message: str = Field(min_length=3, max_length=4000)
    contact: str | None = Field(default=None, max_length=200)
    lang: Lang = "ar"


class NewEvent(Asked):
    name: Literal["visit", "share", "open_ranking", "open_challenge", "open_race", "open_questions"]
    lang: Lang = "ar"


class NewSession(Asked):
    access_token: str = Field(max_length=8000)


class Me(BaseModel):
    signed_in: bool
    games: int
    nickname: str | None = None
    country: str | None = None
    ranked: bool = False
    # When a ranked player may next change country.
    country_free_at: datetime | None = None


class NewProfile(Asked):
    nickname: str = Field(max_length=60)
    country: str = Field(max_length=3)
    # Joining the ranking needs an account.
    ranked: bool = False


class RankedPlayer(BaseModel):
    place: int
    player: uuid.UUID
    nickname: str
    country: str
    points: int
    seconds: int
    me: bool


class RankingOut(BaseModel):
    """The best players, and the ones around me when I am further down."""

    players: int
    top: list[RankedPlayer]
    near: list[RankedPlayer]
    me: RankedPlayer | None


class RankedCountry(BaseModel):
    place: int
    country: str
    average: float
    players: int


class CountriesOut(BaseModel):
    fewest: int
    countries: list[RankedCountry]


class RoomSettings(Asked):
    map: str = "world"
    continent: str | None = Field(None, max_length=16)
    extra: Literal["default", "none", "unlimited"] = "default"
    hard: bool = False
    hints: bool = False


class Racer(BaseModel):
    number: int
    nickname: str
    country: str
    online: bool
    wins: int
    # Whether they are part of the current race. Someone who joins late waits for the next.
    racing: bool
    # Marks only, never names, until the race is over (R-36).
    marks: list[str]
    status: str | None
    place: int | None
    seconds: int | None
    hints: int
    route: list[str] | None


class RaceAnswer(BaseModel):
    map: str
    start: str
    end: str
    path: list[str]


class RoomOut(BaseModel):
    code: str
    settings: RoomSettings
    race: int
    phase: Literal["lobby", "countdown", "racing", "over"]
    # Milliseconds from now, so that a wrong clock on a phone doesn't matter.
    starts_in: int | None
    ends_in: int | None
    host: int | None
    you: int | None = None
    players: list[Racer]
    answer: RaceAnswer | None


class NewChallenge(Asked):
    game: uuid.UUID


class ChallengeCode(BaseModel):
    code: str


class Entry(BaseModel):
    nickname: str
    country: str
    status: str
    perfect: bool
    extra: int | None
    hints: int
    points: int | None
    seconds: int | None
    me: bool


class ChallengeOut(BaseModel):
    """The route isn't told before the player starts, so nobody can prepare."""

    code: str
    map: str
    limit: int | None
    hard: bool
    entries: list[Entry]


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


class ArchiveDay(BaseModel):
    """`result` is a bucket key, or `playing`, or nothing when the day wasn't played."""

    day: date
    number: int
    result: str | None


class RandomDay(BaseModel):
    day: date


class MatchRound(BaseModel):
    kind: str
    units: list[str]
    options: list[Any]


class CommonRound(BaseModel):
    facts: list[str]
    total: int


class BonusOut(BaseModel):
    match: list[MatchRound]
    common: CommonRound | None


class Picks(Asked):
    kind: str
    picks: dict[str, int] = Field(max_length=10)


class Score(BaseModel):
    right: int
    total: int


class Verdict(BaseModel):
    right: bool


class Answers(BaseModel):
    answers: list[str]


class NewAnswer(Asked):
    day: date
    question: str = Field(max_length=40)
    city: str = Field(max_length=20)


class Choice(BaseModel):
    """A city, or an old name. An old name's id says nothing about the city it belongs to."""

    id: str
    name: str


class Try(BaseModel):
    """A wrong city, and how to get from there to the right one. `way` is 0 for north."""

    city: str
    name: str
    country: str
    at: tuple[float, float]
    km: int
    way: int


class AnswerOut(BaseModel):
    city: str
    name: str
    country: str
    at: tuple[float, float]
    right: bool
    fact: str
    more: str


class QuestionOut(BaseModel):
    """The answer only appears once the player found it or used both tries."""

    id: str
    ask: str
    about: str
    choices: list[Choice]
    tries: list[Try]
    answer: AnswerOut | None


class QuestionsOut(BaseModel):
    day: date
    questions: list[QuestionOut]
    done: bool
    next_at: datetime
