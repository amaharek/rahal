"""Bonus rounds after the daily game (PRD R-21, R-22)."""

import random
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from itertools import combinations
from typing import Any

from .pack import MapPack, Unit

KINDS = ("flag", "language", "anthem", "population")
FEWEST, MOST = 3, 6
# Populations this close together would be a coin toss.
TOO_CLOSE = 1.2
MOST_ANSWERS = 15
MANY_NEIGHBOURS = 6


@dataclass(frozen=True)
class Round:
    """Match each unit to its option. The options are shuffled."""

    kind: str
    units: tuple[str, ...]
    options: tuple[Any, ...]
    answers: dict[str, int]

    def right(self, picks: dict[str, int]) -> int:
        return sum(picks.get(unit) == answer for unit, answer in self.answers.items())


def _value(pack: MapPack, unit: Unit, kind: str) -> Any:
    facts = pack.facts
    if facts is None or unit.id not in facts.countries:
        return None
    match kind:
        case "flag":
            return unit.flag
        case "language":
            return facts.languages.get(unit.id)
        case "anthem":
            return facts.anthems.get(unit.id)
        case _:
            digits = len(str(unit.population)) - 2
            return round(unit.population, -digits) if digits > 0 else None


def _alike(kind: str, a: Any, b: Any) -> bool:
    if kind == "population":
        return bool(max(a, b) / min(a, b) < TOO_CLOSE)
    return bool(a == b)


def trivia(pack: MapPack, units: Iterable[str], seed: str) -> list[Round]:
    """A round for each kind of fact that tells enough of these units apart."""
    rounds = []
    for kind in KINDS:
        chosen: dict[str, Any] = {}
        for uid in units:
            value = _value(pack, pack.units[uid], kind)
            if value is None or any(_alike(kind, value, v) for v in chosen.values()):
                continue
            chosen[uid] = value
            if len(chosen) == MOST:
                break
        if len(chosen) < FEWEST:
            continue
        order = list(chosen)
        random.Random(f"{seed}:{kind}").shuffle(order)
        rounds.append(
            Round(
                kind=kind,
                units=tuple(chosen),
                options=tuple(chosen[u] for u in order),
                answers={u: order.index(u) for u in chosen},
            )
        )
    return rounds


@dataclass(frozen=True)
class CommonGround:
    facts: tuple[str, str]
    answers: frozenset[str]


def _from_the_map(pack: MapPack, countries: frozenset[str]) -> dict[str, frozenset[str]]:
    def where(test: Callable[[Unit], bool]) -> frozenset[str]:
        return frozenset(c for c in countries if test(pack.units[c]))

    return {
        "neighbours": where(lambda u: len(pack.unit_neighbours(u.id)) >= MANY_NEIGHBOURS),
        "big": where(lambda u: u.population >= 50_000_000),
        "small": where(lambda u: u.population <= 5_000_000),
    }


def common_ground(pack: MapPack, start: str, end: str) -> CommonGround | None:
    """Two facts that start and end share, and who else shares both. None if no pair is good."""
    known = pack.facts
    if known is None or not {start, end} <= known.countries:
        return None
    ends = {start, end}
    facts = {k: v for k, v in known.shared.items() if ends <= v}
    if pack.units[start].continent == pack.units[end].continent:
        continent = pack.units[start].continent
        facts[f"continent:{continent}"] = frozenset(
            c for c in known.countries if pack.units[c].continent == continent
        )
    for name, true_for in _from_the_map(pack, known.countries).items():
        if ends <= true_for:
            facts[name] = true_for
    for hub in pack.unit_neighbours(start) & pack.unit_neighbours(end) & known.countries:
        facts[f"border:{hub}"] = frozenset(pack.unit_neighbours(hub) & known.countries)

    best: tuple[int, tuple[str, str], frozenset[str]] | None = None
    for a, b in combinations(sorted(facts), 2):
        both = (facts[a] & facts[b]) - ends
        # Both facts have to matter, or the round would really be about one of them.
        narrows = len(both) + 2 < min(len(facts[a] - ends), len(facts[b] - ends))
        if not 3 <= len(both) <= MOST_ANSWERS or not narrows:
            continue
        rank = (abs(len(both) - 6), (a, b), both)
        if best is None or rank[:2] < best[:2]:
            best = rank
    return CommonGround(best[1], best[2]) if best else None
