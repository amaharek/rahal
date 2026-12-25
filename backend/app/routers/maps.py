from typing import Any

from fastapi import APIRouter, Response

from ..errors import problem
from ..games import get_pack
from ..packs import packs
from ..schemas import Lang

router = APIRouter(prefix="/api/maps")
DAY = "public, max-age=86400"


@router.get("")
async def all_maps(lang: Lang, response: Response) -> list[dict[str, Any]]:
    """Everything here comes from the packs, so a new map needs data and no code (R-23)."""
    response.headers["Cache-Control"] = "public, max-age=300"
    return [
        {
            "id": p.id,
            "name": p.names[lang],
            "en": p.names["en"],
            "group": p.group["names"][lang] if p.group else None,
            "size": len(p.units),
        }
        for p in packs().values()
    ]


@router.get("/{map_id}/names")
async def names(map_id: str, lang: Lang, response: Response) -> list[dict[str, Any]]:
    """Every place on a map, with its names in the player's language and in English."""
    response.headers["Cache-Control"] = DAY
    pack = get_pack(map_id)
    return [
        {
            "id": u.id,
            "name": u.names[lang],
            "short": u.short.get(lang, u.names[lang]),
            "en": u.names["en"],
            "also": [*u.aliases.get(lang, []), *(u.aliases.get("en", []) if lang != "en" else [])],
            "flag": u.flag,
            "continent": u.continent,
            "endpoint": u.endpoint,
            "country": pack.facts is not None and u.id in pack.facts.countries,
            "near": sorted(pack.unit_neighbours(u.id)),
        }
        for u in pack.units.values()
    ]


@router.get("/{map_id}/shapes/{unit}")
async def shape(map_id: str, unit: str, response: Response) -> dict[str, Any]:
    if geometry := get_pack(map_id).shapes.get(unit):
        response.headers["Cache-Control"] = DAY
        return geometry
    raise problem(404, "no_unit")
