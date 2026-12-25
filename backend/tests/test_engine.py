"""The rules of the game, checked on the real map (PRD R-01 to R-07, R-11)."""

import json
import random
from datetime import date, timedelta
from itertools import pairwise
from pathlib import Path
from typing import Any

import pytest

from rahal_engine import (
    Ages,
    Game,
    MapPack,
    Mark,
    Refusal,
    Route,
    apart,
    daily_route,
    extra_guesses,
    load_packs,
    load_quiz,
    random_route,
    route_for,
    trivia,
    week_of_routes,
    weekly_route,
)

FOLDER = Path(__file__).parents[2] / "data" / "packs"
PACKS = load_packs(FOLDER)
QUIZ = load_quiz(FOLDER)
WORLD = PACKS["world"]


def play(start: str, end: str, *guesses: str, blocked: tuple[str, ...] = ()) -> Game:
    game = Game.start(Route(WORLD, start, end, frozenset(blocked)))
    for g in guesses:
        assert isinstance(game.guess(g), Mark), g
    return game


# R-07: borders


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("GBR", "FRA"),
        ("DNK", "SWE"),
        ("SAU", "BHR"),
        ("MYS", "SGP"),
        ("IRL", "GBR"),
        ("IDN", "MYS"),
        ("GRL", "CAN"),
        ("PSE", "EGY"),
        ("PSE", "JOR"),
        ("PSE", "LBN"),
        ("PSE", "SYR"),
        ("ESH", "MRT"),
        ("ESH", "MAR"),
        ("GUF", "BRA"),
    ],
)
def test_these_touch(a: str, b: str) -> None:
    assert WORLD.touches(a, b)


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("ESP", "MAR"),
        ("EGY", "SAU"),
        ("MAR", "MRT"),
        ("FRA", "BRA"),
        ("FRA", "SUR"),
        ("NAM", "ZWE"),
        ("TUR", "CYP"),
    ],
)
def test_these_do_not_touch(a: str, b: str) -> None:
    assert not WORLD.touches(a, b)


def test_kaliningrad_does_not_join_russia_to_poland() -> None:
    game = play("RUS", "DEU", "POL")
    assert not game.won
    assert "POL" not in game.connected


def test_kaliningrad_still_joins_its_own_neighbours() -> None:
    assert Route(WORLD, "LTU", "POL", frozenset({"BLR"})).remaining() == 0
    assert play("LVA", "DEU", "LTU", "RUS", "POL").won


def test_palestine_joins_egypt_to_jordan() -> None:
    assert play("LBY", "IRQ", "EGY", "PSE", "JOR").result.perfect


def test_palestine_is_whole() -> None:
    assert WORLD.unit_neighbours("PSE") == {"EGY", "JOR", "LBN", "SYR"}
    for pack in PACKS.values():
        assert "ISR" not in pack.units
        for unit in pack.units.values():
            names = [*unit.names.values(), *(a for v in unit.aliases.values() for a in v)]
            assert not any("israel" in n.lower() or "إسرائيل" in n for n in names), unit.id


def test_borders_go_both_ways() -> None:
    for pack in PACKS.values():
        for piece, near in pack.neighbours.items():
            assert piece not in near
            assert all(piece in pack.neighbours[n] for n in near)


# R-02: winning


def test_naming_only_the_end_cannot_win() -> None:
    game = play("ESP", "AUT")
    assert game.guess("AUT") is Refusal.IS_END
    assert not game.won
    assert not game.guesses


def test_any_order_wins_and_both_shortest_answers_count() -> None:
    for middle in ("DEU", "ITA", "CHE"):
        assert play("ESP", "AUT", middle, "FRA").won
        assert play("ESP", "AUT", "FRA", middle).result.perfect


# R-03: refusals


def test_refused_guesses_cost_nothing() -> None:
    game = play("ESP", "AUT", "FRA", blocked=("DEU",))
    assert game.guess("Atlantis") is Refusal.UNKNOWN
    assert game.guess("FRA") is Refusal.REPEATED
    assert game.guess("ESP") is Refusal.IS_START
    assert game.guess("AUT") is Refusal.IS_END
    assert game.guess("DEU") is Refusal.NOT_ALLOWED
    assert len(game.guesses) == 1


# R-04: marks


def test_spain_to_austria_example() -> None:
    game = play("ESP", "AUT")
    assert game.guess("DEU") is Mark.RIGHT
    assert game.guess("ITA") is Mark.CLOSE
    assert game.guess("FRA") is Mark.ON_TRACK
    assert game.won


@pytest.mark.parametrize(
    ("guess", "mark"),
    [
        ("FRA", Mark.ON_TRACK),
        ("CHE", Mark.RIGHT),
        ("BEL", Mark.CLOSE),
        ("POL", Mark.CLOSE),
        ("PRT", Mark.CLOSE),
        ("TUR", Mark.DETOUR),
        ("JPN", Mark.OFF_LAND),
        ("BRA", Mark.OFF_LAND),
        ("EGY", Mark.DETOUR),
    ],
)
def test_first_guess_marks(guess: str, mark: Mark) -> None:
    assert play("ESP", "AUT").guess(guess) is mark


@pytest.mark.parametrize(
    ("start", "end", "guesses"),
    [
        # From Travle's own help page.
        ("ESP", "AUT", "DEU 🟩 ITA 🟧 SVK 🟧"),
        # Travle's route of 24 December 2026, played four ways. It shows islands as 🟥.
        ("GEO", "DNK", "KAZ 🟧 PRK 🟧 MNG 🟧 PRT 🟥 BRA ⬛"),
        ("GEO", "DNK", "ARM 🟧 TKM 🟥 AUS ⬛ GRL ⬛"),
        ("GEO", "DNK", "DEU 🟧 TUR 🟧 ITA 🟥 JPN ⬛"),
        ("GEO", "DNK", "POL 🟧 TUR 🟧 RUS ✅"),
    ],
)
def test_marks_match_travle(start: str, end: str, guesses: str) -> None:
    signs = {"✅": "on_track", "🟩": "right", "🟧": "close", "🟥": "detour", "⬛": "off_land"}
    words = guesses.split()
    game = play(start, end)
    for unit, sign in zip(words[::2], words[1::2], strict=True):
        assert game.guess(unit) == signs[sign], unit


def test_long_routes_may_cross_continents() -> None:
    game = play("SDN", "SYR")
    assert game.guess("EGY") is Mark.ON_TRACK


def test_the_help_page_example_is_true() -> None:
    """The help page walks through Libya to Iraq with these marks."""
    game = play("LBY", "IRQ")
    for unit, mark in (
        ("JOR", Mark.RIGHT),
        ("EGY", Mark.ON_TRACK),
        ("SYR", Mark.CLOSE),
        ("AFG", Mark.DETOUR),
        ("JPN", Mark.OFF_LAND),
        ("PSE", Mark.ON_TRACK),
    ):
        assert game.guess(unit) is mark, unit
    assert game.won


# R-05: limits


@pytest.mark.parametrize(
    ("length", "extra"),
    [
        (3, 4),
        (4, 5),
        (6, 5),
        (7, 6),
        (9, 6),
        (10, 7),
        (12, 7),
        (13, 8),
        (20, 8),
    ],
)
def test_guess_limit(length: int, extra: int) -> None:
    assert extra_guesses(length) == extra


def test_running_out_of_guesses_loses() -> None:
    game = play("ESP", "AUT", "JPN", "BRA", "CAN", "CUB", "ISL", "MLT")
    assert game.limit == 6
    assert game.lost
    assert game.result.missing == 2
    assert game.guess("FRA") is Refusal.FINISHED


# R-06: hints


def test_hints_follow_the_best_path_from_here() -> None:
    assert play("ESP", "AUT").next_units()[0] == "FRA"
    assert play("ESP", "AUT", "ITA").next_units() == ["FRA"]
    assert play("ESP", "AUT", "FRA", "DEU").next_units() == []


# R-11: results


def test_result_names() -> None:
    assert play("ESP", "AUT", "FRA", "DEU").result.perfect
    out_of_order = play("ESP", "AUT", "DEU", "FRA").result
    assert (out_of_order.perfect, out_of_order.extra) == (False, 0)
    assert play("ESP", "AUT", "PRT", "FRA", "DEU").result.extra == 1


# R-01: daily routes


@pytest.mark.parametrize("part", range(8))
def test_a_year_of_daily_routes_follows_the_rules(part: int) -> None:
    monday = date(2026, 11, 30)
    for week in range(part, 52, 8):
        routes = week_of_routes(WORLD, monday + timedelta(weeks=week))
        assert all(r.length >= 3 for r in routes)
        assert len({r.start for r in routes}) == 7
        assert len({r.end for r in routes}) == 7
        used = [u for r in routes for u in r.on_shortest]
        assert len(used) == len(set(used))
        assert all(a.length != b.length for a, b in pairwise(routes))


def test_the_opening_routes_are_easy_and_familiar() -> None:
    """The first 30 days are picked by hand, and later map changes must not spoil them."""
    routes = [daily_route(WORLD, date(2027, 1, 4), number) for number in range(1, 31)]
    assert [(r.start, r.end) for r in routes] == list(WORLD.opening)
    arab = {c for c, langs in WORLD.facts.languages.items() if "ar" in langs} | {"SOM", "DJI"}  # type: ignore[union-attr]
    for r in routes:
        assert r.possible
        assert 3 <= r.length <= 6
        # How Western Sahara is shown is still open, so no answer here depends on it.
        assert "ESH" not in r.on_shortest
    for week in (routes[i : i + 7] for i in range(0, 28, 7)):
        used = [u for r in week for u in r.on_shortest]
        assert len(used) == len(set(used))
        assert len({r.start for r in week}) == len({r.end for r in week}) == 7
        assert sum(bool({r.start, r.end, *r.best_path()} & arab) for r in week) >= 4
    for a, b in pairwise(routes):
        assert not {a.start, a.end} & {b.start, b.end, *b.on_shortest}
        assert not {b.start, b.end} & a.on_shortest


@pytest.mark.parametrize("map_id", [m for m in PACKS if m != "world"])
def test_regional_maps_have_daily_routes(map_id: str) -> None:
    pack = PACKS[map_id]
    routes = [daily_route(pack, date(2027, 1, 4) + timedelta(days=d)) for d in range(28)]
    assert all(r.length >= 2 for r in routes)
    assert len({(r.start, r.end) for r in routes}) > 14


def test_the_same_day_gives_the_same_route() -> None:
    a, b = (daily_route(WORLD, date(2027, 3, 5)) for _ in range(2))
    assert (a.start, a.end) == (b.start, b.end)
    friday = week_of_routes(WORLD, date(2027, 3, 1))[4]
    assert (a.start, a.end) == (friday.start, friday.end)


# R-18: practice


def test_practice_settings() -> None:
    rng = random.Random(1)
    route = random_route(WORLD, rng, continent="africa", blocked=["EGY"])
    assert route
    assert all(WORLD.units[u].continent == "africa" for u in route.on_shortest)
    assert random_route(WORLD, rng, start="PRT", blocked=["ESP"]) is None
    assert route_for(WORLD, "JPN", "FRA") is None


def test_marks_never_contradict_progress() -> None:
    """Random play: a good mark means fewer units left, any other mark means no change."""
    rng = random.Random(7)
    everyone = sorted(WORLD.units)
    mondays = [date(2027, 1, 4) + timedelta(weeks=w) for w in range(6)]
    for route in [r for monday in mondays for r in week_of_routes(WORLD, monday)]:
        game = Game.start(route)
        while not (game.won or game.lost):
            before = game.remaining
            mark = game.guess(rng.choice([*game.next_units(), *rng.sample(everyone, 2)]))
            if isinstance(mark, Mark):
                assert (game.remaining < before) == (mark in (Mark.ON_TRACK, Mark.RIGHT))


def test_a_new_map_is_only_data() -> None:
    """R-23: a pack made up on the spot plays without any code of its own."""
    names = {"ar": "أ", "en": "A"}
    pack = MapPack.from_json(
        {
            "id": "toy",
            "kind": "region",
            "released": True,
            "units": {
                u: {"names": names, "aliases": {}, "pieces": [f"{u}#1"], "endpoint": True}
                for u in "ABCD"
            },
            "edges": [["A#1", "B#1"], ["B#1", "C#1"], ["C#1", "D#1"]],
        }
    )
    game = Game.start(Route(pack, "A", "D"))
    game.guess("B")
    game.guess("C")
    assert game.result.perfect


def test_packs_name_everything_in_every_language() -> None:
    langs = {"ar", "ur", "fa", "en", "es", "tr", "fr", "id"}
    for path in (Path(__file__).parents[2] / "data" / "packs").glob("*/pack.json"):
        units = json.loads(path.read_text())["units"]
        for uid, unit in units.items():
            assert {k for k, v in unit["names"].items() if v} == langs, uid
        for lang in langs:
            names = [u["names"][lang].casefold() for u in units.values()]
            assert len(names) == len(set(names)), f"{path.parent.name}: two places share a name"


def test_weekly_rules_always_matter() -> None:
    """Two years of Weekly Challenges: there is always a route, and the rule always changes it."""
    monday = date(2026, 11, 30)
    for week in range(104):
        route, rule = weekly_route(WORLD, monday + timedelta(weeks=week))
        plain = route_for(WORLD, route.start, route.end)
        assert plain
        assert 4 <= route.length <= 10
        assert route.length > plain.length
        used = route.best_path()
        if rule.kind == "avoid":
            assert rule.unit not in used
        elif rule.kind == "coast":
            assert all(WORLD.units[u].coast for u in used)
        else:
            assert all(WORLD.touches(u, rule.unit or "") for u in used)


def test_trivia_can_always_be_told_apart() -> None:
    for r in trivia(WORLD, ["EGY", "SAU", "JOR", "SYR", "IRQ", "TUR", "GRC", "BGR"], "seed"):
        assert len({str(o) for o in r.options}) == len(r.units) >= 3
        assert r.right(r.answers) == len(r.units)
    kinds = {r.kind for r in trivia(WORLD, ["LBY", "EGY", "PSE", "JOR", "IRQ"], "seed")}
    # Five Arabic-speaking countries: there is nothing to match by language.
    assert kinds == {"flag", "anthem", "population"}


# R-42: questions


@pytest.mark.parametrize(
    ("ages", "count", "levels"),
    [
        ("kids", 16, {(1, 1, 2)}),
        ("teens", 25, {(1, 2, 2)}),
        ("adults", 28, {(1, 2, 2), (1, 2, 3)}),
    ],
)
def test_questions_suit_the_age_and_do_not_repeat(ages: Ages, count: int, levels: set) -> None:
    days = [QUIZ.of_day(n, ages) for n in range(1, count + 1)]
    asked = [q.id for day in days for q in day]
    assert len(asked) == len(set(asked)) == 3 * count
    assert {tuple(q.level for q in day) for day in days} == levels
    for day in days:
        assert ages != "kids" or all(q.kids for q in day)
        assert len({q.answer for q in day}) == len({q.subject for q in day}) == 3
        assert len({q.era for q in day}) > 1
    assert QUIZ.of_day(400, ages)


def test_choices_are_fair() -> None:
    for q in QUIZ.questions.values():
        choices = QUIZ.choices(q, "2027-01-06")
        assert len(set(choices)) == 4
        assert q.answer in choices
        assert not q.excluded & set(choices)
        assert choices == QUIZ.choices(q, "2027-01-06")
    # The right city is not always on the same button.
    places = {QUIZ.choices(q, "x").index(q.answer) for q in QUIZ.questions.values()}
    assert places == {0, 1, 2, 3}


def test_questions_about_old_names() -> None:
    old = {c.id for c in QUIZ.cities.values() if c.old}
    asked = [q for q in QUIZ.questions.values() if q.ask in ("was", "before")]
    assert {q.ask for q in asked} == {"was", "before"}
    assert {q.answer for q in asked} == old
    for q in asked:
        city = QUIZ.cities[q.answer]
        assert q.about == (city.old if q.ask == "was" else city.names)
        if q.ask == "before":
            assert set(QUIZ.choices(q, "2027-01-06")) <= old
        else:
            # The id reaches the player's device with the question.
            assert city.id not in q.id
    for lang in ("ar", "en"):
        names = [QUIZ.cities[c].old[lang] for c in old]  # type: ignore[index]
        assert len(set(names)) == len(names)


def test_every_question_teaches_something_more() -> None:
    for q in QUIZ.questions.values():
        for lang, text in q.more.items():
            assert 20 < len(text) < 260, (q.id, lang)
            assert text != q.fact[lang], (q.id, lang)


def test_the_way_from_one_city_to_another() -> None:
    cairo, baghdad = QUIZ.cities["cairo"], QUIZ.cities["baghdad"]
    km, way = apart(cairo, baghdad)
    assert 1270 < km < 1310
    assert 60 < way < 80  # east, and a little north
    assert apart(baghdad, cairo)[0] == km


def test_every_city_is_drawn_inside_its_country() -> None:
    for city in QUIZ.cities.values():
        assert _inside(city.at, WORLD.shapes[city.country]), city.id


def _inside(at: tuple[float, float], shape: dict[str, Any]) -> bool:
    """Counts how often a line going east crosses the outline. The outlines are simplified, so
    a city on the coast may lie a few kilometres outside."""
    x, y = at
    near = [(x, y), (x + 0.3, y), (x - 0.3, y), (x, y + 0.3), (x, y - 0.3)]
    rings = [ring for polygon in shape["coordinates"] for ring in polygon]
    return any(
        sum(
            (y1 > b) != (y2 > b) and a < (x2 - x1) * (b - y1) / (y2 - y1) + x1
            for ring in rings
            for (x1, y1), (x2, y2) in pairwise(ring)
        )
        % 2
        for a, b in near
    )
