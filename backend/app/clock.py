"""The day changes at 00:00 UTC for everyone (PRD D-08)."""

from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated

from fastapi import Depends, Header

from .config import settings

# Someone halfway through at midnight may still finish. Later than this, it no longer counts.
GRACE = timedelta(hours=1)


def _moment(x_test_day: Annotated[datetime | None, Header()] = None) -> datetime:
    if x_test_day and settings().allow_test_clock:
        return x_test_day.replace(tzinfo=UTC)
    return datetime.now(UTC)


Moment = Annotated[datetime, Depends(_moment)]


def _today(moment: Moment) -> date:
    return moment.date()


Today = Annotated[date, Depends(_today)]


def day_ends(day: date) -> datetime:
    return datetime.combine(day + timedelta(days=1), time(), UTC)


def day_number(day: date) -> int:
    return (day - settings().first_day).days + 1


def week_of(day: date) -> date:
    """The Monday a day belongs to."""
    return day - timedelta(days=day.weekday())


def week_number(monday: date) -> int:
    return (monday - week_of(settings().first_day)).days // 7 + 1


def closes(mode: str, day: date) -> datetime:
    """When the shared route changes: every midnight, or every Monday."""
    return day_ends(day + timedelta(days=6) if mode == "weekly" else day)
