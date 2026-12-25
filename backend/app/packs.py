from functools import lru_cache

from rahal_engine import MapPack, Quiz, load_packs, load_quiz

from .config import settings


@lru_cache
def packs() -> dict[str, MapPack]:
    """Every map players can see. Maps still waiting for a decision are left out."""
    return {k: p for k, p in load_packs(settings().packs_dir).items() if p.released}


@lru_cache
def quiz() -> Quiz:
    return load_quiz(settings().packs_dir)
