"""Three questions a day about Arab and Muslim history and geography (PRD R-42)."""

import json
import random
from dataclasses import dataclass, field
from math import asin, atan2, cos, degrees, radians, sin, sqrt
from pathlib import Path
from typing import Any, Literal

CHOICES = 4
TRIES = 2
# Wrong choices come from the nearest cities. The harder the question, the nearer they are.
NEAREST = {1: 24, 2: 14, 3: 8}
# Who the questions are for: under 12, 12 to 17, or older.
Ages = Literal["kids", "teens", "adults"]
# Two cities this close would be the same dot on the map.
SAME_DOT_KM = 60


@dataclass(frozen=True)
class City:
    id: str
    country: str
    at: tuple[float, float]  # longitude, latitude
    names: dict[str, str]
    old: dict[str, str] | None = None  # what the city was called before


@dataclass(frozen=True)
class Question:
    id: str
    ask: str
    answer: str
    level: int
    kids: bool  # whether players under 12 may get it
    era: str
    about: dict[str, str]
    fact: dict[str, str]
    more: dict[str, str]
    source: str
    excluded: frozenset[str]

    @property
    def subject(self) -> str:
        """Such as "saladin" for both his birth and his death."""
        return self.id.partition("-")[0]


@dataclass(frozen=True)
class Quiz:
    cities: dict[str, City]
    questions: dict[str, Question] = field(repr=False)

    def of_day(self, number: int, ages: Ages) -> list[Question]:
        """Three questions, easiest first. `number` counts days, and nothing repeats in a cycle."""
        cycle = 0
        while number > len(days := self._cycle(cycle, ages)):
            number -= len(days)
            cycle += 1
        return days[number - 1]

    def _cycle(self, cycle: int, ages: Ages) -> list[list[Question]]:
        """As many days as the questions last. Each age group has an order of its own."""
        rng = random.Random(f"rahal:quiz:{ages}:{cycle}")
        level: dict[int, list[Question]] = {1: [], 2: [], 3: []}
        for q in self.questions.values():
            if q.kids or ages != "kids":
                level[q.level].append(q)
        for group in level.values():
            rng.shuffle(group)
        easy, medium, hard = level.values()
        if ages == "kids":
            # Two easy ones and a medium one.
            length = min(len(easy) // 2, len(medium))
            second, last = easy[length:], medium
        elif ages == "teens":
            # An easy one and two medium ones.
            length = min(len(easy), len(medium) // 2)
            second, last = medium[:length], medium[length:]
        else:
            # Easy, medium, hard. There are fewer hard ones, so on some days a second medium one
            # takes their place.
            length = min(len(easy), len(medium), (len(medium) + len(hard)) // 2)
            second, last = medium[:length], hard + medium[length:]
            rng.shuffle(last)
        days = []
        for first in easy[:length]:
            day = [first]
            for pool in (second, last):
                fits = next((q for q in pool if _goes_with(q, day)), pool[0])
                pool.remove(fits)
                day.append(fits)
            days.append(day)
        return days

    def choices(self, question: Question, seed: str) -> list[str]:
        """The right city and three others, shuffled."""
        rng = random.Random(f"{seed}:{question.id}")
        right = self.cities[question.answer]
        others = sorted(
            (km, city.id)
            for city in self.cities.values()
            # When the choices are old names, only cities that have one can be offered.
            if (city.old or question.ask != "before")
            and city.id not in question.excluded
            and (km := apart(right, city)[0]) > SAME_DOT_KM
        )
        near = [city for _, city in others[: NEAREST[question.level]]]
        picked = [question.answer, *rng.sample(near, CHOICES - 1)]
        rng.shuffle(picked)
        return picked


def _goes_with(question: Question, day: list[Question]) -> bool:
    """A day has three different people or places, three answers, and more than one era."""
    return all(question.answer != q.answer and question.subject != q.subject for q in day) and (
        len(day) < 2 or len({question.era, *(q.era for q in day)}) > 1
    )


def apart(a: City, b: City) -> tuple[int, int]:
    """How far b is from a in kilometres, and which way: 0 is north, 90 is east."""
    (x1, y1), (x2, y2) = ((radians(lon), radians(lat)) for lon, lat in (a.at, b.at))
    bend = sin((y2 - y1) / 2) ** 2 + cos(y1) * cos(y2) * sin((x2 - x1) / 2) ** 2
    way = atan2(sin(x2 - x1) * cos(y2), cos(y1) * sin(y2) - sin(y1) * cos(y2) * cos(x2 - x1))
    return round(2 * 6371 * asin(sqrt(bend))), round(degrees(way)) % 360


def load_quiz(folder: Path) -> Quiz:
    bank: dict[str, Any] = json.loads((folder / "questions.json").read_text("utf-8"))
    return Quiz(
        cities={
            key: City(key, c["country"], (c["at"][0], c["at"][1]), c["names"], c.get("old"))
            for key, c in bank["places"].items()
        },
        questions={
            q["id"]: Question(
                **{k: q[k] for k in ("id", "ask", "answer", "level", "kids", "era")},
                **{k: q[k] for k in ("about", "fact", "more")},
                source=q["source"],
                excluded=frozenset(q["not"]),
            )
            for q in bank["questions"]
        },
    )
