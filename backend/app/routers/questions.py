"""Three questions a day about Arab and Muslim history and geography (PRD R-42)."""

from datetime import date

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from rahal_engine import TRIES, Question, apart

from ..clock import GRACE, Moment, Today, day_ends, day_number
from ..db import Db
from ..errors import problem
from ..models import QuestionDay, QuestionTries, now
from ..packs import quiz
from ..players import AnyPlayer, KnownPlayer
from ..schemas import AnswerOut, Choice, Lang, NewAnswer, QuestionOut, QuestionsOut, Try

router = APIRouter(prefix="/api/questions")

Tries = dict[str, list[str]]
# A question, and the cities to choose from.
Plan = list[tuple[Question, list[str]]]


async def _plan(db: Db, day: date) -> Plan:
    """The day's questions, chosen and saved now if this is the first time."""
    row = await db.get(QuestionDay, day)
    if row is None:
        chosen = [
            {"id": q.id, "choices": quiz().choices(q, f"{day}")}
            for q in quiz().of_day(max(1, day_number(day)))
        ]
        saved = insert(QuestionDay).values(day=day, questions=chosen).on_conflict_do_nothing()
        await db.execute(saved)
        row = await db.get_one(QuestionDay, day)
    # A question can be taken out because it was wrong. The day then has one less.
    known = quiz().questions
    return [(known[q["id"]], q["choices"]) for q in row.questions if q["id"] in known]


def _over(question: Question, tried: list[str]) -> bool:
    return question.answer in tried or len(tried) >= TRIES


def _done(plan: Plan, tries: Tries) -> bool:
    return all(_over(q, tries.get(q.id, [])) for q, _ in plan)


def _view(day: date, plan: Plan, tries: Tries, lang: Lang) -> QuestionsOut:
    return QuestionsOut(
        day=day,
        questions=[_question(q, choices, tries.get(q.id, []), lang) for q, choices in plan],
        done=_done(plan, tries),
        next_at=day_ends(day),
    )


def _question(q: Question, choices: list[str], tried: list[str], lang: Lang) -> QuestionOut:
    cities = quiz().cities
    right = cities[q.answer]
    wrong = []
    for city in (cities[c] for c in tried if c != q.answer):
        km, way = apart(city, right)
        wrong.append(
            Try(
                city=city.id,
                name=city.names[lang],
                country=city.country,
                at=city.at,
                km=km,
                way=way,
            )
        )
    answer = AnswerOut(
        city=right.id,
        name=right.names[lang],
        country=right.country,
        at=right.at,
        right=q.answer in tried,
        fact=q.fact[lang],
    )
    return QuestionOut(
        id=q.id,
        ask=q.ask,
        about=q.about[lang],
        choices=[Choice(id=c, name=cities[c].names[lang]) for c in choices],
        tries=wrong,
        answer=answer if _over(q, tried) else None,
    )


@router.get("")
async def today_s(lang: Lang, db: Db, player: AnyPlayer, today: Today) -> QuestionsOut:
    mine = await db.get(QuestionTries, (player.id, today))
    return _view(today, await _plan(db, today), mine.tries if mine else {}, lang)


@router.post("")
async def answer(
    asked: NewAnswer, lang: Lang, db: Db, player: KnownPlayer, moment: Moment
) -> QuestionsOut:
    # Someone halfway through at midnight may still finish, like with a route.
    if asked.day > moment.date() or moment >= day_ends(asked.day) + GRACE:
        raise problem(404, "no_day")
    plan = await _plan(db, asked.day)
    found = next(((q, choices) for q, choices in plan if q.id == asked.question), None)
    if found is None or asked.city not in found[1]:
        raise problem(422, "unknown")
    # Two taps at once must not both count as the first try.
    key = {"player_id": player.id, "day": asked.day}
    fresh = {**key, "tries": {}, "started_at": now()}
    await db.execute(insert(QuestionTries).values(**fresh).on_conflict_do_nothing())
    row = select(QuestionTries).filter_by(**key).with_for_update()
    mine = (await db.scalars(row)).one()
    tried = mine.tries.get(asked.question, [])
    # The same answer again means the reply to the first one got lost. Just show it.
    if asked.city not in tried:
        if _over(found[0], tried):
            raise problem(409, "finished")
        mine.tries = {**mine.tries, asked.question: [*tried, asked.city]}
        if _done(plan, mine.tries):
            mine.finished_at = now()
    return _view(asked.day, plan, mine.tries, lang)
