"""Nickname, flag, and joining the ranking (R-32, R-34, R-35)."""

from datetime import datetime, timedelta

from .errors import problem
from .models import Player, now
from .nicknames import tidy
from .packs import packs
from .schemas import NewProfile

COUNTRY_LOCK = timedelta(days=30)


def countries() -> frozenset[str]:
    facts = packs()["world"].facts
    return facts.countries if facts else frozenset()


def country_free_at(player: Player) -> datetime | None:
    """When a ranked player may next change country, or None if they may now."""
    if not player.ranked or player.country_since is None:
        return None
    free = player.country_since + COUNTRY_LOCK
    return free if free > now() else None


def update(player: Player, asked: NewProfile) -> bool:
    """Saves the profile. Returns whether the player has just joined the ranking."""
    nickname = tidy(asked.nickname)
    if nickname is None:
        raise problem(422, "bad_nickname")
    if asked.country not in countries():
        raise problem(422, "bad_country")
    if asked.ranked and player.user_id is None:
        raise problem(403, "sign_in_first")
    joining = asked.ranked and not player.ranked
    if player.country != asked.country and country_free_at(player):
        raise problem(409, "country_locked")
    if joining or player.country != asked.country:
        player.country_since = now()
    player.nickname, player.country = nickname, asked.country
    player.ranked = player.ranked or asked.ranked
    return joining


def need_nickname(player: Player) -> None:
    if player.nickname is None or player.country is None:
        raise problem(403, "need_nickname")
