"""Points and rankings (R-30 to R-34). Only the world map's daily is ranked."""

import uuid
from datetime import date, timedelta
from typing import Any

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert

from .clock import week_of
from .db import Db
from .errors import problem
from .models import Game, Player, Report, Standing
from .schemas import CountriesOut, RankedCountry, RankedPlayer, RankingOut

WORLD = "*"
TOP, NEAR = 20, 2
# With fewer, one strong player could carry a country (R-33).
FEWEST_PLAYERS = 20
# This many different people have to report a player before everyone stops seeing them.
REPORTS_TO_HIDE = 5


def points(won: bool, perfect: bool, extra: int, hints: int) -> int:
    if not won:
        return 0
    return max(5, (100 if perfect else 90 - 10 * extra) - 5 * hints)


def game_points(game: Game) -> int:
    return points(game.status == "won", game.perfect, game.extra or 0, game.hints)


def game_seconds(game: Game) -> int:
    if game.finished_at is None:
        return 0
    return int((game.finished_at - game.started_at) / timedelta(seconds=1))


def period_key(period: str, day: date) -> str:
    return {"day": f"d:{day}", "week": f"w:{week_of(day)}"}.get(period, "all")


async def record(db: Db, player: Player, game: Game) -> None:
    """Adds a finished daily to the rankings, once."""
    if not (player.ranked and player.user_id and player.country and game.day):
        return
    if game.mode != "daily" or game.map_id != "world" or game.status == "playing":
        return
    mark = "!" if player.hidden else ""
    scopes = [mark + WORLD, mark + player.country]
    score = {"points": game_points(game), "seconds": game_seconds(game)}
    today = [
        {"period": period_key("day", game.day), "scope": s, "player_id": player.id, **score}
        for s in scopes
    ]
    added = await db.execute(
        insert(Standing).values(today).on_conflict_do_nothing().returning(Standing.scope)
    )
    if len(added.all()) != len(scopes):
        return  # Already counted. One ranked try per account per day.
    longer = [
        {**row, "period": period_key(period, game.day)}
        for period in ("week", "all")
        for row in today
    ]
    more = insert(Standing).values(longer)
    await db.execute(
        more.on_conflict_do_update(
            index_elements=["period", "scope", "player_id"],
            set_={
                "points": Standing.points + more.excluded.points,
                "seconds": Standing.seconds + more.excluded.seconds,
            },
        )
    )


async def record_today(db: Db, player: Player, today: date) -> None:
    """Counts a daily played earlier today, before joining or signing in."""
    game = await db.scalar(
        select(Game).where(
            Game.player_id == player.id,
            Game.mode == "daily",
            Game.map_id == "world",
            Game.day == today,
        )
    )
    if game:
        await record(db, player, game)


async def ranking(db: Db, me: Player | None, period: str, scope: str) -> RankingOut:
    here = and_(Standing.period == period, Standing.scope == scope)
    order = (Standing.points.desc(), Standing.seconds, Standing.player_id)
    top = await _rows(db, select(Standing).where(here).order_by(*order).limit(TOP), 1, me)
    total = await db.scalar(select(func.count()).select_from(Standing).where(here)) or 0
    mine = await db.get(Standing, (period, scope, me.id)) if me else None
    if mine is None:
        return RankingOut(players=total, top=top, near=[], me=None)

    def beside(ahead: bool) -> Any:
        """Who comes before or after me: more points, or the same in less time."""
        points_, seconds, player = Standing.points, Standing.seconds, Standing.player_id
        first = points_ > mine.points if ahead else points_ < mine.points
        second = seconds < mine.seconds if ahead else seconds > mine.seconds
        third = player < mine.player_id if ahead else player > mine.player_id
        same = points_ == mine.points
        return or_(first, and_(same, second), and_(same, seconds == mine.seconds, third))

    count = select(func.count()).select_from(Standing)
    place = (await db.scalar(count.where(here, beside(True))) or 0) + 1
    backwards = (Standing.points, Standing.seconds.desc(), Standing.player_id.desc())
    above = list(
        await db.scalars(
            select(Standing).where(here, beside(True)).order_by(*backwards).limit(NEAR)
        )
    )
    near = await _rows(
        db,
        select(Standing)
        .where(
            here,
            Standing.player_id.in_(
                [
                    *(s.player_id for s in above),
                    me.id if me else None,
                    *await db.scalars(
                        select(Standing.player_id)
                        .where(here, beside(False))
                        .order_by(*order)
                        .limit(NEAR)
                    ),
                ]
            ),
        )
        .order_by(*order),
        place - len(above),
        me,
    )
    own = next(r for r in near if r.me)
    return RankingOut(players=total, top=top, near=near if place > TOP else [], me=own)


async def _rows(db: Db, query: Any, first: int, me: Player | None) -> list[RankedPlayer]:
    """Places are given out before leaving out the players I reported, so they stay true."""
    standings = list(await db.scalars(query))
    ids = [s.player_id for s in standings]
    players = {p.id: p for p in await db.scalars(select(Player).where(Player.id.in_(ids)))}
    unseen: set[uuid.UUID] = set()
    if me:
        unseen = set(await db.scalars(select(Report.player_id).where(Report.reporter_id == me.id)))
    return [
        RankedPlayer(
            place=place,
            player=s.player_id,
            nickname=players[s.player_id].nickname or "",
            country=players[s.player_id].country or "",
            points=s.points,
            seconds=s.seconds,
            me=me is not None and s.player_id == me.id,
        )
        for place, s in enumerate(standings, first)
        if s.player_id not in unseen
    ]


async def countries(db: Db, period: str) -> CountriesOut:
    """Average points per ranked player, so large countries don't win on size."""
    average, players = func.avg(Standing.points), func.count()
    rows = await db.execute(
        select(Standing.scope, average, players)
        .where(Standing.period == period, Standing.scope != WORLD, Standing.scope.not_like("!%"))
        .group_by(Standing.scope)
        .having(players >= FEWEST_PLAYERS)
        .order_by(average.desc(), func.avg(Standing.seconds), Standing.scope)
    )
    return CountriesOut(
        fewest=FEWEST_PLAYERS,
        countries=[
            RankedCountry(place=i, country=c, average=round(float(a), 1), players=n)
            for i, (c, a, n) in enumerate(rows, 1)
        ],
    )


async def report(db: Db, reporter: Player, player_id: uuid.UUID) -> None:
    """The reporter stops seeing this player now, and everyone does after enough reports."""
    if reporter.user_id is None:
        raise problem(403, "sign_in_first")
    player = await db.get(Player, player_id, with_for_update=True)
    if player is None or player.id == reporter.id:
        raise problem(404, "no_player")
    await db.execute(
        insert(Report).values(reporter_id=reporter.id, player_id=player_id).on_conflict_do_nothing()
    )
    reports = await db.scalar(select(func.count()).where(Report.player_id == player_id)) or 0
    if reports >= REPORTS_TO_HIDE and not player.hidden:
        await set_hidden(db, player, True)


async def set_hidden(db: Db, player: Player, hidden: bool) -> None:
    player.hidden = hidden
    scope = Standing.scope
    await db.execute(
        update(Standing)
        .where(Standing.player_id == player.id)
        .values(scope="!" + scope if hidden else func.ltrim(scope, "!"))
        .execution_options(synchronize_session=False)
    )
