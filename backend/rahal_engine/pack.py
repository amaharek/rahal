"""Map packs: the countries or regions of a map, and which of them touch.

A unit is something a player can name. A unit can have several pieces, such as Russia and
Kaliningrad, and pieces of one unit are not joined to each other (PRD R-07).
"""

import json
from dataclasses import dataclass, field
from functools import cached_property
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class Unit:
    id: str
    names: dict[str, str]
    aliases: dict[str, list[str]]
    pieces: tuple[str, ...]
    endpoint: bool
    continent: str | None = None
    population: int = 0
    coast: bool = True
    flag: str | None = None
    # A shorter name for the map, where the full one would cover its neighbours.
    short: dict[str, str] = field(default_factory=dict)

    @property
    def main(self) -> str:
        """The piece a route starts from or ends at."""
        return f"{self.id}#1"


@dataclass(frozen=True)
class Facts:
    """What the bonus rounds ask about (PRD R-21, R-22). Only the world map has these."""

    countries: frozenset[str]
    languages: dict[str, tuple[str, ...]]
    anthems: dict[str, dict[str, str]]
    # Such as "org:EU" or "language:ar", with the countries it is true for.
    shared: dict[str, frozenset[str]]

    @classmethod
    def from_json(cls, facts: dict[str, Any]) -> "Facts":
        return cls(
            countries=frozenset(facts["countries"]),
            languages={c: tuple(v) for c, v in facts["languages"].items()},
            anthems=facts["anthems"],
            shared={k: frozenset(v) for k, v in facts["shared"].items()},
        )


@dataclass(frozen=True)
class MapPack:
    id: str
    kind: str
    released: bool
    units: dict[str, Unit]
    neighbours: dict[str, frozenset[str]]
    shapes: dict[str, dict[str, Any]] = field(repr=False, default_factory=dict)
    country: str | None = None
    names: dict[str, str] = field(default_factory=dict)
    group: dict[str, Any] | None = None
    facts: Facts | None = None
    # The first daily routes, picked by hand, as starts and ends.
    opening: tuple[tuple[str, str], ...] = ()

    @classmethod
    def from_json(
        cls,
        pack: dict[str, Any],
        shapes: dict[str, Any] | None = None,
        facts: dict[str, Any] | None = None,
    ) -> "MapPack":
        units = {
            uid: Unit(id=uid, **{**u, "pieces": tuple(u["pieces"])})
            for uid, u in pack["units"].items()
        }
        touching: dict[str, set[str]] = {p: set() for u in units.values() for p in u.pieces}
        for a, b in pack["edges"]:
            touching[a].add(b)
            touching[b].add(a)
        return cls(
            id=pack["id"],
            kind=pack["kind"],
            released=pack["released"],
            country=pack.get("country"),
            names=pack.get("names", {}),
            group=pack.get("group"),
            facts=Facts.from_json(facts) if facts else None,
            opening=tuple((start, end) for start, end in pack.get("opening", ())),
            units=units,
            neighbours={p: frozenset(n) for p, n in touching.items()},
            shapes={f["id"]: f["geometry"] for f in (shapes or {"features": []})["features"]},
        )

    @cached_property
    def landmass(self) -> dict[str, int]:
        """Which connected stretch of land each piece belongs to."""
        seen: dict[str, int] = {}
        for number, root in enumerate(self.neighbours):
            if root in seen:
                continue
            stack = [root]
            while stack:
                piece = stack.pop()
                if piece not in seen:
                    seen[piece] = number
                    stack.extend(self.neighbours[piece])
        return seen

    def touches(self, a: str, b: str) -> bool:
        """Whether any piece of unit `a` touches any piece of unit `b`."""
        return any(
            q in self.neighbours[p] for p in self.units[a].pieces for q in self.units[b].pieces
        )

    def unit_neighbours(self, uid: str) -> set[str]:
        return {q.split("#")[0] for p in self.units[uid].pieces for q in self.neighbours[p]}


def load_packs(folder: Path) -> dict[str, MapPack]:
    packs = {}
    for path in sorted(folder.glob("*/pack.json")):
        shapes = json.loads((path.parent / "shapes.json").read_text("utf-8"))
        extra = path.parent / "facts.json"
        facts = json.loads(extra.read_text("utf-8")) if extra.exists() else None
        pack = MapPack.from_json(json.loads(path.read_text("utf-8")), shapes, facts)
        packs[pack.id] = pack
    return packs
