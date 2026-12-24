"""A small brake on repeated requests, kept in memory."""

import time
from collections import defaultdict, deque

from fastapi import Depends, Request
from fastapi.params import Depends as Dependency

from .errors import problem

_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def at_most(count: int, seconds: float) -> Dependency:
    """Allows `count` requests per visitor to this address in `seconds`."""

    def check(request: Request) -> None:
        host = request.client.host if request.client else ""
        route = request.scope["route"].path
        hits, clock = _hits[(route, host)], time.monotonic()
        while hits and hits[0] < clock - seconds:
            hits.popleft()
        if len(hits) >= count:
            raise problem(429, "slow_down")
        hits.append(clock)

    dependency: Dependency = Depends(check)
    return dependency
