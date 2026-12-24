"""Settings, read from the environment. See .env.example."""

from datetime import date
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RAHAL_", extra="ignore")

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5433/rahal"
    # Signs guest cookies.
    secret_key: str = "local-development-only-change-me"  # noqa: S105
    # Shared with the sign-in service, which signs its tokens with it.
    jwt_secret: str = "local-development-only-change-me"  # noqa: S105
    auth_url: str = "http://localhost:9999"
    packs_dir: Path = Path(__file__).parents[2] / "data" / "packs"
    # The first daily game. The archive starts here.
    first_day: date = date(2026, 12, 1)
    # Lets tests choose what day it is. Never set this on a real server.
    allow_test_clock: bool = False
    secure_cookies: bool = False


@lru_cache
def settings() -> Settings:
    return Settings()
