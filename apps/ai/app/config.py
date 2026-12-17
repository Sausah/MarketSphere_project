from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("../../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    log_level: str = "INFO"
    ai_host: str = "0.0.0.0"
    ai_port: int = 8000
    ai_provider: Literal["mock", "openai"] = "mock"
    ai_require_human_approval: bool = True
    embedding_dimension: int = 1536
    database_url: str = (
        "postgresql://marketsphere:marketsphere_dev_password@localhost:5432/marketsphere"
    )
    redis_url: str = "redis://localhost:6379"


@lru_cache
def get_settings() -> Settings:
    return Settings()
