"""Three questions a day about Arab and Muslim history and geography (PRD R-42)."""

from datetime import date

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from rahal_engine import TRIES, Ages, Question, apart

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


async def _plan(db: Db, day: date, ages: Ages) -> Plan:
    """The day's questions for an age group, chosen and saved now if this is the first time."""
    row = await db.get(QuestionDay, (day, ages))
    if row is None:
        chosen = [
            {"id": q.id, "choices": quiz().choices(q, f"{day}")}
            for q in quiz().of_day(max(1, day_number(day)), ages)
        ]
        key = {"day": day, "ages": ages}
        saved = insert(QuestionDay).values(**key, questions=chosen).on_conflict_do_nothing()
        await db.execute(saved)
        row = await db.get_one(QuestionDay, (day, ages))
    # A question can be taken out because it was wrong. The day then has one less.
    known = quiz().questions
    return [(known[q["id"]], q["choices"]) for q in row.questions if q["id"] in known]


def _button(question: Question, choices: list[str], city: str) -> str:
    """A choice's id on the player's device. Among old names, the city's own would be the answer."""
    return f"name-{choices.index(city) + 1}" if question.ask == "before" else city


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
                city=_button(q, choices, city.id),
                name=city.names[lang],
                country=city.country,
                at=city.at,
                km=km,
                way=way,
            )
        )
    answer = AnswerOut(
        city=_button(q, choices, right.id),
        name=right.names[lang],
        country=right.country,
        at=right.at,
        right=q.answer in tried,
        fact=q.fact[lang],
        more=q.more[lang],
    )
    return QuestionOut(
        id=q.id,
        ask=q.ask,
        about=q.about[lang],
        choices=[
            Choice(
                id=_button(q, choices, c),
                name=((q.ask == "before" and cities[c].old) or cities[c].names)[lang],
            )
            for c in choices
        ],
        tries=wrong,
        answer=answer if _over(q, tried) else None,
    )


@router.get("")
async def today_s(lang: Lang, ages: Ages, db: Db, player: AnyPlayer, today: Today) -> QuestionsOut:
    mine = await db.get(QuestionTries, (player.id, today))
    plan = await _plan(db, today, mine.ages if mine else ages)
    return _view(today, plan, mine.tries if mine else {}, lang)


@router.post("")
async def answer(
    asked: NewAnswer, lang: Lang, ages: Ages, db: Db, player: KnownPlayer, moment: Moment
) -> QuestionsOut:
    # Someone halfway through at midnight may still finish, like with a route.
    if asked.day > moment.date() or moment >= day_ends(asked.day) + GRACE:
        raise problem(404, "no_day")
    begun = await db.get(QuestionTries, (player.id, asked.day))
    if begun:
        ages = begun.ages
    plan = await _plan(db, asked.day, ages)
    found = next(((q, choices) for q, choices in plan if q.id == asked.question), None)
    if found is None:
        raise problem(422, "unknown")
    question, choices = found
    city = next((c for c in choices if _button(question, choices, c) == asked.city), None)
    if city is None:
        raise problem(422, "unknown")
    # Two taps at once must not both count as the first try.
    key = {"player_id": player.id, "day": asked.day}
    fresh = {**key, "ages": ages, "tries": {}, "started_at": now()}
    await db.execute(insert(QuestionTries).values(**fresh).on_conflict_do_nothing())
    row = select(QuestionTries).filter_by(**key).with_for_update()
    mine = (await db.scalars(row.execution_options(populate_existing=True))).one()
    tried = mine.tries.get(asked.question, [])
    # The same answer again means the reply to the first one got lost. Just show it.
    if city not in tried:
        if _over(question, tried):
            raise problem(409, "finished")
        mine.tries = {**mine.tries, asked.question: [*tried, city]}
        if _done(plan, mine.tries):
            mine.finished_at = now()
    return _view(asked.day, plan, mine.tries, lang)
