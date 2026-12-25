"""Choosing routes: the shared daily route, and random routes for practice (PRD R-01, R-18)."""

import random
from collections.abc import Iterable
from datetime import date, timedelta
from itertools import combinations

from .pack import MapPack
from .rules import Route

WORLD_LENGTHS = {3: 5, 4: 6, 5: 5, 6: 4, 7: 2, 8: 1}
MAX_ATTEMPTS = 500
TRIES_PER_DAY = 600
# Skip routes with a great many equally short answers: they use up the week's countries.
MAX_SPREAD = 2


def route_for(pack: MapPack, start: str, end: str, blocked: Iterable[str] = ()) -> Route | None:
    """A playable route, or None when the two can't be joined that way."""
    shut = frozenset(blocked)
    if start not in pack.units or end not in pack.units or {start, end} & shut:
        return None
    route = Route(pack, start, end, shut)
    return route if route.possible else None


def week_of_routes(pack: MapPack, monday: date) -> list[Route]:
    """Seven routes for one week, planned together so they don't give each other away."""
    rng = random.Random(f"rahal:{pack.id}:{monday.isoformat()}")
    pool = sorted(u.id for u in pack.units.values() if u.endpoint)
    if pack.kind != "world":
        return _small_week(pack, rng, pool)
    for _attempt in range(MAX_ATTEMPTS):
        # The wanted lengths are drawn first, so long routes aren't crowded out by short ones.
        wanted = _varied(rng)
        week: dict[int, Route] = {}
        # Longest first: they touch the most countries and are the hardest to place.
        for day in sorted(range(7), key=lambda d: -wanted[d]):
            for _ in range(TRIES_PER_DAY):
                route = route_for(pack, *rng.sample(pool, 2))
                if (
                    route
                    and route.length == wanted[day]
                    and len(route.on_shortest) <= route.length * MAX_SPREAD
                    and not any(_clash(route, other) for other in week.values())
                ):
                    week[day] = route
                    break
            else:
                break
        if len(week) == 7:
            return [week[d] for d in range(7)]
    raise RuntimeError(f"No week of routes for {pack.id} after {MAX_ATTEMPTS} attempts")


def _varied(rng: random.Random) -> list[int]:
    """Seven lengths, never the same two days running."""
    out: list[int] = []
    while len(out) < 7:
        pick = rng.choices(list(WORLD_LENGTHS), list(WORLD_LENGTHS.values()))[0]
        if not out or pick != out[-1]:
            out.append(pick)
    return out


def _clash(a: Route, b: Route) -> bool:
    return a.start == b.start or a.end == b.end or bool(a.on_shortest & b.on_shortest)


def _small_week(pack: MapPack, rng: random.Random, pool: list[str]) -> list[Route]:
    """A map of 13 regions can't give seven routes with nothing in common.

    So the rule there is softer: never the same two regions twice in a week, longer routes
    more often.
    """
    routes = [r for a, b in combinations(pool, 2) if (r := route_for(pack, a, b)) and r.length > 1]
    week: list[Route] = []
    while len(week) < 7:
        route = routes.pop(rng.choices(range(len(routes)), [r.length**2 for r in routes])[0])
        flip = rng.random() < 0.5
        week.append(Route(pack, route.end, route.start) if flip else route)
    return week


def daily_route(pack: MapPack, day: date, number: int = 0) -> Route:
    """The route everyone gets on `day`. The same day always gives the same route.

    `number` counts from the first day the game was open. The first ones are picked by hand.
    """
    if 1 <= number <= len(pack.opening):
        return Route(pack, *pack.opening[number - 1])
    monday = day - timedelta(days=day.weekday())
    return week_of_routes(pack, monday)[day.weekday()]


def random_route(
    pack: MapPack,
    rng: random.Random,
    start: str | None = None,
    end: str | None = None,
    continent: str | None = None,
    blocked: Iterable[str] = (),
) -> Route | None:
    """A route that fits the player's practice settings, or None if there isn't one."""
    shut = set(blocked)
    if continent:
        shut |= {u.id for u in pack.units.values() if u.continent != continent}
    pool = [u.id for u in pack.units.values() if u.endpoint and u.id not in shut]
    starts = [start] if start else rng.sample(pool, len(pool))
    ends = [end] if end else rng.sample(pool, len(pool))
    fallback = None
    for tried, (a, b) in enumerate((a, b) for a in starts for b in ends if a != b):
        route = route_for(pack, a, b, shut)
        if route and route.length >= (3 if pack.kind == "world" else 2):
            return route
        fallback = fallback or route
        if tried > 3000:
            break
    return fallback
