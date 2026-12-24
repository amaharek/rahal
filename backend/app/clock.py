"""The day changes at 00:00 UTC for everyone (PRD D-08)."""

from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated

from fastapi import Depends, Header

from .config import settings


def _today(x_test_day: Annotated[date | None, Header()] = None) -> date:
    if x_test_day and settings().allow_test_clock:
        return x_test_day
    return datetime.now(UTC).date()


Today = Annotated[date, Depends(_today)]


def day_ends(day: date) -> datetime:
    return datetime.combine(day + timedelta(days=1), time(), UTC)


def day_number(day: date) -> int:
    return (day - settings().first_day).days + 1
