"""Signing in, and never losing stats (R-17)."""

import uuid
from datetime import timedelta

import jwt
from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.orm import aliased

from .codes import new_code
from .config import settings
from .db import Db
from .errors import problem
from .models import Event, Game, Player, QuestionTries, Room, Seat, Transfer, now

CODE_LIFE = timedelta(minutes=15)


def user_from_token(token: str) -> uuid.UUID:
    """Checks a token from the sign-in service and returns whose it is."""
    try:
        claims = jwt.decode(
            token,
            settings().jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
            options={"require": ["exp", "sub"]},
        )
        return uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError) as e:
        raise problem(401, "bad_sign_in") from e


async def sign_in(db: Db, guest: Player | None, user_id: uuid.UUID) -> Player:
    """The player for an account. Whatever this device played as a guest comes along."""
    account = await db.scalar(select(Player).where(Player.user_id == user_id).with_for_update())
    if guest is not None and guest.user_id is not None:
        guest = None  # Someone else was signed in here. Their games stay theirs.
    if account is None:
        account = guest or Player()
        account.user_id = user_id
        db.add(account)
        await db.flush()
    elif guest is not None:
        await _merge(db, guest, account)
    return account


async def _merge(db: Db, guest: Player, account: Player) -> None:
    """Moves a guest's games over. Where both played the same day, the account's game stays."""
    if account.nickname is None:
        account.nickname, account.country = guest.nickname, guest.country
    theirs = aliased(Game)
    played = (
        select(theirs.id)
        .where(
            theirs.player_id == account.id,
            or_(
                and_(
                    theirs.mode == Game.mode,
                    theirs.map_id == Game.map_id,
                    theirs.day == Game.day,
                ),
                theirs.challenge == Game.challenge,
                and_(theirs.room == Game.room, theirs.race == Game.race),
            ),
        )
        .exists()
    )
    await db.execute(
        update(Game)
        .where(Game.player_id == guest.id, ~played)
        .values(player_id=account.id)
        .execution_options(synchronize_session=False)
    )
    answered = select(QuestionTries.day).where(QuestionTries.player_id == account.id)
    await db.execute(
        update(QuestionTries)
        .where(QuestionTries.player_id == guest.id, QuestionTries.day.not_in(answered))
        .values(player_id=account.id)
        .execution_options(synchronize_session=False)
    )
    await db.execute(update(Room).where(Room.host_id == guest.id).values(host_id=account.id))
    seated = select(Seat.room).where(Seat.player_id == account.id)
    await db.execute(
        update(Seat)
        .where(Seat.player_id == guest.id, Seat.room.not_in(seated))
        .values(player_id=account.id)
        .execution_options(synchronize_session=False)
    )
    await db.execute(update(Event).where(Event.player_id == guest.id).values(player_id=account.id))
    await db.execute(delete(Player).where(Player.id == guest.id))
    db.expunge(guest)


async def count_games(db: Db, player: Player) -> int:
    """Finished games, which is what a player would miss."""
    query = select(func.count()).where(Game.player_id == player.id, Game.status != "playing")
    return await db.scalar(query) or 0


async def make_code(db: Db, player: Player) -> Transfer:
    if player.user_id is not None:
        raise problem(409, "already_signed_in")
    await db.execute(delete(Transfer).where(Transfer.player_id == player.id))
    transfer = Transfer(code=new_code(), player_id=player.id, expires_at=now() + CODE_LIFE)
    db.add(transfer)
    await db.flush()
    return transfer


async def find_code(db: Db, code: str) -> Player:
    tidy = code.upper().replace("-", "").replace(" ", "")
    transfer = await db.get(Transfer, tidy)
    if transfer is None or transfer.expires_at < now():
        raise problem(404, "bad_code")
    return await db.get_one(Player, transfer.player_id)


async def use_code(db: Db, code: str, mine: Player | None) -> Player:
    """Makes this device the code's player. The code works once."""
    if mine is not None and mine.user_id is not None:
        raise problem(409, "already_signed_in")
    source = await find_code(db, code)
    await db.execute(delete(Transfer).where(Transfer.player_id == source.id))
    return source
