from functools import lru_cache

from rahal_engine import MapPack, load_packs

from .config import settings


@lru_cache
def packs() -> dict[str, MapPack]:
    """Every map players can see. Maps still waiting for a decision are left out."""
    return {k: p for k, p in load_packs(settings().packs_dir).items() if p.released}
