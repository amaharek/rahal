"""Feedback, usage counts and the daily reminder (R-13, R-40)."""

from datetime import time
from typing import Annotated

from fastapi import APIRouter, Query, Response

from ..clock import Today
from ..db import Db
from ..limits import at_most
from ..models import Event, Feedback
from ..players import KnownPlayer
from ..schemas import Lang, NewEvent, NewFeedback

router = APIRouter(prefix="/api")

REMINDER = {
    "ar": "رحلة اليوم في رحّال جاهزة",
    "ur": "رحال میں آج کا سفر تیار ہے",
    "fa": "سفر امروز رحال آماده است",
    "en": "Today's Rahal route is ready",
    "es": "La ruta de hoy de Rahal está lista",
    "tr": "Bugünün Rahal rotası hazır",
    "fr": "La route du jour de Rahal est prête",
    "id": "Rute Rahal hari ini sudah siap",
}


@router.post("/feedback", status_code=204, dependencies=[at_most(5, 600)])
async def feedback(asked: NewFeedback, db: Db) -> None:
    db.add(Feedback(message=asked.message, contact=asked.contact, lang=asked.lang))


@router.post("/events", status_code=204)
async def event(asked: NewEvent, db: Db, player: KnownPlayer) -> None:
    """The website calls this only for players who agreed to be counted."""
    db.add(Event(player_id=player.id, name=asked.name, lang=asked.lang))


@router.get("/reminder.ics")
async def reminder(
    lang: Lang, today: Today, url: Annotated[str, Query(max_length=200)], at: time = time(9)
) -> Response:
    """A daily calendar entry. Its time has no zone, so it follows the player's own clock."""
    link = url.replace("\r", "").replace("\n", "")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Rahal//Daily//EN",
        "BEGIN:VEVENT",
        "UID:daily@rahal",
        f"DTSTAMP:{today:%Y%m%d}T000000Z",
        f"DTSTART:{today:%Y%m%d}T{at:%H%M}00",
        "DURATION:PT5M",
        "RRULE:FREQ=DAILY",
        f"SUMMARY:{REMINDER[lang]}",
        f"URL:{link}",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        f"DESCRIPTION:{REMINDER[lang]}",
        "TRIGGER:PT0M",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
        "",
    ]
    return Response(
        "\r\n".join(lines),
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="rahal.ics"'},
    )
