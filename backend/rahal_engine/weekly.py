"""The Weekly Challenge: a harder route with one special rule (PRD R-20)."""

import random
from dataclasses import dataclass
from datetime import date

from .pack import MapPack
from .routes import route_for
from .rules import Route

KINDS = ("avoid", "coast", "border")
TRIES = 20_000
LONGEST = 10
# A country needs this many neighbours before "only along its border" is worth playing.
MANY_NEIGHBOURS = 8


@dataclass(frozen=True)
class Rule:
    """`avoid` a country, use only countries with a `coast`, or only those that `border` one."""

    kind: str
    unit: str | None = None

    def blocks(self, pack: MapPack, start: str, end: str) -> frozenset[str]:
        match self.kind:
            case "avoid":
                shut = {self.unit or ""}
            case "coast":
                shut = {u.id for u in pack.units.values() if not u.coast}
            case _:
                shut = set(pack.units) - pack.unit_neighbours(self.unit or "")
        return frozenset(shut - {start, end})


def weekly_route(pack: MapPack, monday: date) -> tuple[Route, Rule]:
    """The challenge for a week. Kinds of rule take turns, so two weeks running always differ."""
    rng = random.Random(f"rahal:weekly:{pack.id}:{monday.isoformat()}")
    kind = KINDS[monday.toordinal() // 7 % len(KINDS)]
    pool = sorted(u.id for u in pack.units.values() if u.endpoint)
    hubs = [u for u in pool if len(pack.unit_neighbours(u)) >= MANY_NEIGHBOURS]
    for _ in range(TRIES):
        start, end = rng.sample(pool, 2)
        plain = route_for(pack, start, end)
        if plain is None:
            continue
        rule = Rule(kind)
        if kind == "avoid":
            rule = Rule(kind, rng.choice(sorted(plain.on_shortest)))
        elif kind == "border":
            hub = rng.choice(hubs)
            if hub in (start, end):
                continue
            rule = Rule(kind, hub)
        route = route_for(pack, start, end, rule.blocks(pack, start, end))
        if route is None or not 4 <= route.length <= LONGEST:
            continue
        # The rule has to matter: without it, there would be a shorter way.
        if route.length > plain.length and len(route.on_shortest) <= route.length * 2:
            return route, rule
    raise RuntimeError(f"No weekly route for {pack.id} in the week of {monday}")
