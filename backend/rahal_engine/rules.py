"""Guesses, marks, limits and results (PRD R-02 to R-06, R-11)."""

import heapq
from dataclasses import dataclass, field
from enum import StrEnum
from functools import cached_property
from math import inf

from .pack import MapPack


class Mark(StrEnum):
    ON_TRACK = "on_track"  # ✅
    RIGHT = "right"  # 🟩
    CLOSE = "close"  # 🟧
    DETOUR = "detour"  # 🟥
    OFF_LAND = "off_land"  # ⬛


class Refusal(StrEnum):
    """Why a guess was not accepted. A refused guess never costs a turn."""

    UNKNOWN = "unknown"
    REPEATED = "repeated"
    IS_START = "is_start"
    IS_END = "is_end"
    NOT_ALLOWED = "not_allowed"
    FINISHED = "finished"


def extra_guesses(length: int) -> int:
    """How many guesses a player gets beyond the shortest answer (R-05)."""
    for longest, extra in ((3, 4), (6, 5), (9, 6), (12, 7)):
        if length <= longest:
            return extra
    return 8


@dataclass(frozen=True)
class Route:
    """A start, an end, and the units that may not be used between them."""

    pack: MapPack
    start: str
    end: str
    blocked: frozenset[str] = frozenset()

    @cached_property
    def closed(self) -> frozenset[str]:
        """Pieces no path may pass through: blocked units, and exclaves of start and end."""
        units = self.pack.units
        shut = {p for u in self.blocked for p in units[u].pieces}
        ends = {p for u in (self.start, self.end) for p in units[u].pieces}
        return frozenset(shut | ends) - {self.first, self.last}

    @property
    def first(self) -> str:
        return self.pack.units[self.start].main

    @property
    def last(self) -> str:
        return self.pack.units[self.end].main

    def _costs(self, guessed: frozenset[str], source: str, target: str) -> dict[str, float]:
        """Fewest new units needed to get from `source` to every piece."""
        best: dict[str, float] = {source: 0}
        queue: list[tuple[float, str]] = [(0, source)]
        while queue:
            cost, piece = heapq.heappop(queue)
            if cost > best[piece] or piece == target:
                continue
            for near in self.pack.neighbours[piece]:
                if near in self.closed or near == source:
                    continue
                step = 0 if near == target or near.split("#")[0] in guessed else 1
                if cost + step < best.get(near, inf):
                    best[near] = cost + step
                    heapq.heappush(queue, (cost + step, near))
        return best

    def remaining(self, guessed: frozenset[str] = frozenset()) -> float:
        """Fewest extra units still needed to win. Infinite when there is no path."""
        return self._costs(guessed, self.first, self.last).get(self.last, inf)

    @cached_property
    def length(self) -> int:
        """Units in the shortest answer."""
        steps = self.remaining()
        if steps == inf:
            raise ValueError(f"No path from {self.start} to {self.end}")
        return int(steps)

    @property
    def possible(self) -> bool:
        return self.start != self.end and self.remaining() not in (0, inf)

    @cached_property
    def on_shortest(self) -> frozenset[str]:
        """Every unit that is part of at least one shortest answer."""
        ahead = self._costs(frozenset(), self.first, self.last)
        back = self._costs(frozenset(), self.last, self.first)
        return frozenset(
            piece.split("#")[0]
            for piece in ahead
            if piece not in (self.first, self.last)
            and ahead[piece] + back.get(piece, inf) - 1 == self.length
        )

    def best_path(self, guessed: frozenset[str] = frozenset()) -> list[str]:
        """One cheapest way to finish, as units from start to end, both left out.

        Among equally cheap ways it prefers the fewest steps, then a fixed order, so the same
        game always gets the same hint.
        """
        queue: list[tuple[int, int, tuple[str, ...]]] = [(0, 0, (self.first,))]
        done: set[str] = set()
        while queue:
            cost, steps, path = heapq.heappop(queue)
            piece = path[-1]
            if piece == self.last:
                return [p.split("#")[0] for p in path[1:-1]]
            if piece in done:
                continue
            done.add(piece)
            for near in self.pack.neighbours[piece]:
                if near not in done and near not in self.closed:
                    step = 0 if near == self.last else self._step(near, guessed)
                    heapq.heappush(queue, (cost + step, steps + 1, (*path, near)))
        return []

    def _step(self, piece: str, guessed: frozenset[str]) -> int:
        return 0 if piece.split("#")[0] in guessed else 1

    def through(self, unit: str, guessed: frozenset[str]) -> float:
        """Fewest new units on a path that uses `unit` and visits nothing twice."""
        return min(self._through(piece, guessed) for piece in self.pack.units[unit].pieces)

    def _through(self, middle: str, guessed: frozenset[str]) -> float:
        """Two paths from `middle`, one to each end, that share no piece.

        Two rounds of cheapest augmenting path on a graph where each piece is split into an
        "in" and an "out" side, so that no piece can be used twice.
        """
        if middle in self.closed:
            return inf
        used_edge: set[tuple[str, str]] = set()  # piece -> piece steps in the current paths
        inside: set[str] = set()  # pieces the current paths pass through
        total: float = self._step(middle, guessed)
        ends = {self.first, self.last}
        reached: set[str] = set()
        for _ in range(2):
            source = (middle, "out")
            best: dict[tuple[str, str], float] = {source: 0}
            came: dict[tuple[str, str], tuple[str, str]] = {}
            queue = [source]
            while queue:
                node = queue.pop(0)
                piece, side = node
                cost = best[node]
                moves: list[tuple[tuple[str, str], float]] = []
                if side == "out":
                    moves += [
                        ((n, "in"), 0)
                        for n in self.pack.neighbours[piece]
                        if n not in self.closed and n != middle and (piece, n) not in used_edge
                    ]
                    if piece in inside:
                        moves.append(((piece, "in"), -self._step(piece, guessed)))
                else:
                    if piece not in inside and piece not in ends:
                        moves.append(((piece, "out"), self._step(piece, guessed)))
                    moves += [((p, "out"), 0) for p, n in used_edge if n == piece]
                for target, price in moves:
                    if cost + price < best.get(target, inf):
                        best[target] = cost + price
                        came[target] = node
                        queue.append(target)
            goals = [(e, "in") for e in ends - reached if (e, "in") in best]
            if not goals:
                return inf
            goal = min(goals, key=lambda g: best[g])
            total += best[goal]
            reached.add(goal[0])
            node = goal
            while node != source:
                previous = came[node]
                if previous[0] == node[0]:
                    (inside.add if node[1] == "out" else inside.discard)(node[0])
                elif previous[1] == "out":
                    used_edge.add((previous[0], node[0]))
                else:
                    used_edge.discard((node[0], previous[0]))
                node = previous
        return total


@dataclass(frozen=True)
class Guess:
    unit: str
    mark: Mark


@dataclass(frozen=True)
class Result:
    won: bool
    perfect: bool
    extra: int  # guesses beyond the shortest answer
    missing: int  # units still needed when the guesses ran out


@dataclass
class Game:
    """One play of a route. `limit` is the total number of guesses, or None for no limit."""

    route: Route
    limit: int | None
    guesses: list[Guess] = field(default_factory=list)

    @classmethod
    def start(cls, route: Route, extra: int | None = None, unlimited: bool = False) -> "Game":
        allowed = extra_guesses(route.length) if extra is None else extra
        return cls(route, None if unlimited else route.length + allowed)

    @property
    def guessed(self) -> frozenset[str]:
        return frozenset(g.unit for g in self.guesses)

    @property
    def remaining(self) -> int:
        return int(self.route.remaining(self.guessed))

    @property
    def won(self) -> bool:
        return self.remaining == 0

    @property
    def lost(self) -> bool:
        return self.limit is not None and len(self.guesses) >= self.limit and not self.won

    @property
    def connected(self) -> frozenset[str]:
        """Guessed units joined to the start through other guesses."""
        guessed, seen, stack = self.guessed, set[str](), [self.route.first]
        while stack:
            for near in self.route.pack.neighbours[stack.pop()]:
                if (
                    near not in seen
                    and near not in self.route.closed
                    and near.split("#")[0] in guessed
                ):
                    seen.add(near)
                    stack.append(near)
        return frozenset(p.split("#")[0] for p in seen)

    def check(self, unit: str) -> Refusal | None:
        if self.won or self.lost:
            return Refusal.FINISHED
        if unit not in self.route.pack.units:
            return Refusal.UNKNOWN
        if unit == self.route.start:
            return Refusal.IS_START
        if unit == self.route.end:
            return Refusal.IS_END
        if unit in self.guessed:
            return Refusal.REPEATED
        if unit in self.route.blocked:
            return Refusal.NOT_ALLOWED
        return None

    def guess(self, unit: str) -> Mark | Refusal:
        if refusal := self.check(unit):
            return refusal
        mark = self._mark(unit)
        self.guesses.append(Guess(unit, mark))
        return mark

    def _mark(self, unit: str) -> Mark:
        pack, before = self.route.pack, self.guessed
        land = pack.landmass[self.route.first]
        if all(pack.landmass[p] != land for p in pack.units[unit].pieces):
            return Mark.OFF_LAND
        best = self.route.remaining(before)
        if self.route.remaining(before | {unit}) < best:
            after = Game(self.route, None, [*self.guesses, Guess(unit, Mark.RIGHT)])
            return Mark.ON_TRACK if unit in after.connected else Mark.RIGHT
        return Mark.CLOSE if self.route.through(unit, before) <= best + 1 else Mark.DETOUR

    def next_units(self) -> list[str]:
        """Units still to be named on the best path from here, in order. Used for hints."""
        return [u for u in self.route.best_path(self.guessed) if u not in self.guessed]

    @property
    def result(self) -> Result:
        count, length = len(self.guesses), self.route.length
        return Result(
            won=self.won,
            perfect=self.won and count == length and self._in_order(),
            extra=max(0, count - length),
            missing=self.remaining,
        )

    def _in_order(self) -> bool:
        """Whether the guesses walk from the start to the end, one border at a time."""
        here = {self.route.first}
        near = self.route.pack.neighbours
        for g in self.guesses:
            here = {
                p for p in self.route.pack.units[g.unit].pieces if any(p in near[h] for h in here)
            }
        return any(self.route.last in near[h] for h in here)
