# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0", "pyyaml>=6"]
# ///
"""Build the map packs from pinned sources and overrides.yaml.

Each pack is two files: pack.json (names, pieces, borders; used by the server)
and shapes.json (outlines; used to draw the map). Run with `make data`.
"""

import hashlib
import json
import re
import sys
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import shapely
import yaml
from shapely.geometry import mapping, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

HERE = Path(__file__).parent
CACHE = HERE / ".cache"
PACKS = HERE / "packs"
LANGS = ["ar", "ur", "fa", "en", "es", "tr", "fr", "id"]

CONTINENTS = {
    "Africa": "africa", "Asia": "asia", "Europe": "europe", "Oceania": "oceania",
    "North America": "north_america", "South America": "south_america",
}
# Generic words such as "Governorate" say nothing about which region it is.
GENERIC = {
    "ar": r"^(محافظة|ولاية|منطقة|جهة|إقليم)\s+",
    "ur": r"^(محافظہ|منطقہ|صوبہ|ولایت)\s+|\s+(محافظہ|گورنری|علاقہ|صوبہ|ولایت|گورنریٹ|محافظات)$",
    "fa": r"^(استان|ولایت|منطقه|محافظه)\s+",
    "en": r"\s+(Governorate|Province|Region)$",
    "es": r"^(Gobernación|Provincia|Región|Gobernorato)\s+(de la |de los |del |de |)",
    "tr": r"\s+(Valiliği|İli|Bölgesi|ili|Vilayeti|muhafazası|Muhafazası|Eyaleti|valiliği)$",
    "fr": r"^(Gouvernorat|Province|Région)\s+(de la |de l'|de l’|du |des |de |d'|d’|)",
    "id": r"^(Kegubernuran|Provinsi|Wilayah|Daerah|Gubernuran)\s+",
}


def fetch(name: str, src: dict) -> Path:
    path = CACHE / f"{name}.geojson"
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        with urllib.request.urlopen(src["url"], timeout=120) as r:
            path.write_bytes(r.read())
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != src["sha256"]:
        sys.exit(f"{name}: hash mismatch, got {digest}")
    return path


def load(path: Path) -> list[dict]:
    return json.loads(path.read_text())["features"]


def polygons(geom) -> list:
    return [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon"]


def touching(items: list[tuple[str, object]], gap: float) -> set[tuple[str, str]]:
    """Pairs of ids whose shapes touch, or are closer than `gap` degrees."""
    geoms = [g for _, g in items]
    left, right = STRtree(geoms).query(geoms, predicate="dwithin", distance=gap)
    return {
        tuple(sorted((items[a][0], items[b][0])))
        for a, b in zip(left, right, strict=True)
        if items[a][0] != items[b][0]
    }


def simplified(shapes: dict[str, object], tolerance: float, digits: int) -> dict:
    """Simplify shared borders together, so neighbours never drift apart."""
    ids = list(shapes)
    geoms = shapely.coverage_simplify([shapes[i] for i in ids], tolerance)
    features = []
    for uid, simple in zip(ids, geoms, strict=True):
        parts = sorted(polygons(simple), key=lambda p: -p.area)
        # Drop specks, but always keep the largest part so nothing vanishes.
        kept = parts[:1] + [p for p in parts[1:] if p.area > tolerance**2 * 4]
        point = parts[0].representative_point()
        geometry = shapely.set_precision(
            shapely.MultiPolygon(kept), 10**-digits, mode="pointwise"
        )
        features.append({
            "id": uid,
            "at": [round(point.x, 2), round(point.y, 2)],
            "geometry": rewind(mapping(geometry), digits),
        })
    return {"features": features}


def rewind(geometry: dict, digits: int) -> dict:
    """d3-geo wants outer rings clockwise, the opposite of the GeoJSON standard."""
    def ring(points, clockwise):
        points = [[round(x, digits), round(y, digits)] for x, y in points]
        area = sum(
            (b[0] - a[0]) * (b[1] + a[1])
            for a, b in zip(points, points[1:], strict=False)
        )
        return points if (area > 0) == clockwise else points[::-1]

    polys = geometry["coordinates"]
    if geometry["type"] == "Polygon":
        polys = [polys]
    return {
        "type": "MultiPolygon",
        "coordinates": [
            [ring(r, i == 0) for i, r in enumerate(poly) if len(r) >= 4] for poly in polys
        ],
    }


def write(map_id: str, pack: dict, shapes: dict) -> None:
    out = PACKS / map_id
    out.mkdir(parents=True, exist_ok=True)
    dump = {"ensure_ascii": False, "separators": (",", ":")}
    (out / "pack.json").write_text(
        json.dumps(pack, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    )
    (out / "shapes.json").write_text(json.dumps(shapes, **dump) + "\n")
    size = (out / "shapes.json").stat().st_size // 1024
    print(f"{map_id}: {len(pack['units'])} units, {len(pack['edges'])} borders, {size} KB")


def build_world(src: dict, cfg: dict) -> dict:
    rules = cfg["world"]
    merge = dict(rules["merge"])
    if cfg["switches"]["western_sahara"] == "morocco":
        merge["SAH"] = "MAR"
    split = set(rules["split"])
    rename = lambda c: rules["rename"].get(c, c)  # noqa: E731

    info = {f["properties"]["ADM0_A3"]: f["properties"] for f in load(src["ne_10m_countries"])}
    parts = defaultdict(list)
    people = defaultdict(int)
    for f in info.values():
        people[merge.get(f["ADM0_A3"], f["ADM0_A3"])] += int(f["POP_EST"])
    for f in load(src["ne_10m_units"]):
        p = f["properties"]
        code = p["GU_A3"] if p["GU_A3"] in rules["territories"] else p["ADM0_A3"]
        if code in rules["territories"]:
            info[code] = p
            people[code] = int(p["POP_EST"])
        if code in rules["exclude"]:
            continue
        geom = shape(f["geometry"]).buffer(0)
        for cut in rules["cede"]:
            if cut["from"] == code:
                area = shapely.Polygon(cut["area"])
                parts[cut["to"]].append(geom.intersection(area))
                geom = geom.difference(area)
        parts[merge.get(code, code)].append(geom)
    shapes = {c: unary_union(g) for c, g in parts.items()}

    # Each separate piece of a split country is its own node in the border graph.
    nodes: list[tuple[str, object]] = []
    for code, geom in shapes.items():
        nodes += [(f"{code}/{i}", p) for i, p in enumerate(polygons(geom))]
    pairs = {
        (a, b) for a, b in touching(nodes, 1e-6) if a.split("/")[0] != b.split("/")[0]
    }
    area = {n: g.area for n, g in nodes}
    touched = defaultdict(set)
    for a, b in pairs:
        touched[a].add(b.split("/")[0])
        touched[b].add(a.split("/")[0])
    piece_of = {}
    for code in shapes:
        own = [n for n in area if n.startswith(code + "/")]
        main = max(own, key=area.get)
        extra = 1
        for n in sorted(own, key=area.get, reverse=True):
            # Only an exclave between two or more neighbours can carry a route.
            if code in split and n != main and len(touched[n]) >= 2:
                extra += 1
                piece_of[n] = f"{rename(code)}#{extra}"
            else:
                piece_of[n] = f"{rename(code)}#1"
    edges = {tuple(sorted((piece_of[a], piece_of[b]))) for a, b in pairs}
    first = lambda c: f"{rename(c)}#1"  # noqa: E731
    edges |= {tuple(sorted((first(a), first(b)))) for a, b in rules["add_edges"]}
    edges -= {tuple(sorted((first(a), first(b)))) for a, b in rules["drop_edges"]}

    pieces = defaultdict(set)
    for p in piece_of.values():
        pieces[p.split("#")[0]].add(p)
    linked = {p.split("#")[0] for e in edges for p in e}
    units = {}
    for code in shapes:
        p, uid = info[code], rename(code)
        names = {lang: p[f"NAME_{lang.upper()}"] for lang in LANGS}
        names.update(cfg["names"].get(uid, {}))
        flag = {"XKX": "xk"}.get(uid, p["ISO_A2_EH"].lower())
        region = "south_america" if uid == "GUF" else CONTINENTS.get(p["CONTINENT"], "oceania")
        units[uid] = {
            "names": names,
            "aliases": cfg["aliases"].get(uid, {}),
            "short": rules["short"].get(uid, {}),
            "pieces": sorted(pieces[uid]),
            "continent": region,
            "population": people[code],
            "coast": uid not in rules["landlocked"],
            "flag": flag,
            "endpoint": uid in linked and uid not in rules["not_endpoints"],
        }
    pack = {
        "id": "world",
        "kind": "world",
        "names": cfg["map_names"]["world"],
        "released": "world" in cfg["released_maps"],
        "units": units,
        "edges": sorted(map(list, edges)),
        "opening": [pair for week in rules["opening"] for pair in week],
    }
    write("world", pack, simplified({rename(c): g for c, g in shapes.items()}, 0.08, 2))
    write_facts(units)
    return {uid: u["names"] for uid, u in units.items()}


def write_facts(units: dict) -> None:
    """Checks the hand-made facts against the map, and adds what the map already knows."""
    facts = yaml.safe_load((HERE / "facts.yaml").read_text())
    countries = set(facts["languages"]) | set(facts["also_countries"])
    shared = {key: set(members) for key, members in facts["shared"].items()}
    shared["landlocked"] = {c for c in countries if not units[c]["coast"]}
    for country, languages in facts["languages"].items():
        for language in languages:
            shared.setdefault(f"language:{language}", set()).add(country)
    named = [*countries, *facts["anthems"], *(c for m in shared.values() for c in m)]
    if unknown := {c for c in named if c not in units}:
        sys.exit(f"facts.yaml names countries that aren't on the map: {sorted(unknown)}")
    if strays := {c for m in shared.values() for c in m} - countries:
        sys.exit(f"facts.yaml needs a language entry for {sorted(strays)}")
    out = {
        "countries": sorted(countries),
        "languages": {
            c: v for c, v in facts["languages"].items() if c not in facts["partial"]
        },
        "anthems": {
            c: v if isinstance(v, dict) else {"title": v} for c, v in facts["anthems"].items()
        },
        "shared": {k: sorted(v) for k, v in sorted(shared.items()) if len(v) > 1},
    }
    text = json.dumps(out, ensure_ascii=False, indent=1, sort_keys=True)
    (PACKS / "world" / "facts.json").write_text(text + "\n")


def clean(name: str, lang: str) -> str:
    out = re.sub(GENERIC[lang], "", name.strip()).strip()
    return out[:1].upper() + out[1:] if out else name


def build_region(map_id: str, src: dict, cfg: dict, admin1: list[dict], world: dict) -> None:
    rules = cfg["regional"][map_id]
    natural = {
        f["properties"]["iso_3166_2"]: f
        for f in admin1
        if f["properties"]["adm0_a3"] == rules["country"]
    }
    if rules["source"] == "natural_earth":
        shapes = {k: shape(f["geometry"]).buffer(0) for k, f in natural.items()}
    else:
        shapes = {
            f["properties"]["shapeISO"]: shape(f["geometry"]).buffer(0)
            for f in load(src[rules["source"]])
        }
    if carve := rules.get("carve"):
        cut = next(
            shape(f["geometry"]).buffer(0)
            for f in load(src[carve["source"]])
            if f["properties"]["shapeName"] == carve["shape"]
        )
        whole = shapes[carve["from"]]
        inside = max(polygons(whole.intersection(cut)), key=lambda g: g.area)
        shapes[carve["id"]] = inside
        shapes[carve["from"]] = whole.difference(inside)
    if len(shapes) != rules["count"]:
        sys.exit(f"{map_id}: expected {rules['count']} regions, got {len(shapes)}")

    edges = touching(list(shapes.items()), 1e-4)
    units = {}
    for code in shapes:
        names = {}
        if code in natural:
            p = natural[code]["properties"]
            names = {lang: clean(p[f"name_{lang}"], lang) for lang in LANGS}
        names.update(cfg["regional_names"].get(code, {}))
        units[code] = {
            "names": names, "aliases": {}, "pieces": [f"{code}#1"],
            "endpoint": any(code in e for e in edges),
        }
    pack = {
        "id": map_id,
        "kind": "region",
        "names": world[rules["country"]],
        "group": {"id": rules["group"], "names": cfg["groups"][rules["group"]]},
        "country": rules["country"],
        "released": map_id in cfg["released_maps"],
        "units": units,
        "edges": sorted([f"{a}#1", f"{b}#1"] for a, b in edges),
    }
    write(map_id, pack, simplified(shapes, 0.01, 3))


ASKS = {"born", "died", "founded", "capital", "landmark", "event", "name", "was", "before"}
ERAS = {"early", "golden", "empires", "modern"}


def write_questions(world: dict) -> None:
    """Checks the questions and turns them into what the server reads."""
    bank = yaml.safe_load((HERE / "questions.yaml").read_text())
    places = {}
    for key, place in bank["places"].items():
        country, at = place.pop("in"), place.pop("at")
        if country not in world or set(place) != set(LANGS):
            sys.exit(f"questions.yaml: check the place {key}")
        places[key] = {"country": country, "at": at, "names": place}
    for key, names in bank["old_names"].items():
        if key not in places or set(names) != set(LANGS):
            sys.exit(f"questions.yaml: check the old name of {key}")
        places[key]["old"] = names
    seen = set()
    for q in bank["questions"]:
        # Questions about old names take both names from the lists above.
        if q["ask"] in ("was", "before") and "about" not in q:
            q["about"] = places.get(q["answer"], {}).get("old" if q["ask"] == "was" else "names", {})
        q["not"] = q.get("not", [])
        q["kids"] = q.get("kids", True)
        if not (
            q["id"] not in seen
            and q["ask"] in ASKS
            and q["era"] in ERAS
            and q["level"] in (1, 2, 3)
            and q["kids"] in (True, False)
            and {q["answer"], *q["not"]} <= set(places)
            and set(q["about"]) == set(q["fact"]) == set(q.get("more", ())) == set(LANGS)
            and (q["ask"] != "before" or "old" in places[q["answer"]])
        ):
            sys.exit(f"questions.yaml: check the question {q['id']}")
        seen.add(q["id"])
    text = json.dumps({"places": places, "questions": bank["questions"]}, ensure_ascii=False, indent=1)
    (PACKS / "questions.json").write_text(text + "\n")
    print(f"questions: {len(seen)} about {len({q['answer'] for q in bank['questions']})} cities")


def main() -> None:
    cfg = yaml.safe_load((HERE / "overrides.yaml").read_text())
    sources = yaml.safe_load((HERE / "sources.yaml").read_text())
    with ThreadPoolExecutor() as pool:
        paths = dict(zip(sources, pool.map(fetch, sources, sources.values()), strict=True))
    world = build_world(paths, cfg)
    write_questions(world)
    admin1 = load(paths["ne_10m_admin1"])
    for map_id in cfg["regional"]:
        build_region(map_id, paths, cfg, admin1, world)


if __name__ == "__main__":
    main()
