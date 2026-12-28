from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./return_dev.db"
    return_db_schema: str = "return_app"
    xai_api_key: str = ""
    return_ai_model: str = "grok-4.20-0309-non-reasoning"
    return_stt_model: str = "grok-voice-transcribe-2.0"
    return_price_in: float = 1.25
    return_price_out: float = 2.50
    return_stt_usd_per_hour: float = 0.10
    return_monthly_usd: float = 5.0
    return_per_day: int = 50
    return_per_minute: int = 10
    return_joins_per_day: int = 10

    cf_account_id: str = ""
    cf_api_token: str = ""
    hf_token: str = ""
    return_embed_model: str = "@cf/baai/bge-m3"

    return_cors_origins: str = "*"
    return_trust_proxy: bool = False
    return_env: str = "development"

    max_audio_bytes: int = 5 * 1024 * 1024  # 5 MB
    max_output_tokens: int = 1200

    @property
    def normalized_database_url(self) -> str:
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+asyncpg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and not url.startswith("postgresql+asyncpg://"):
            return "postgresql+asyncpg://" + url[len("postgresql://") :]
        return url

    @property
    def is_postgres(self) -> bool:
        return self.normalized_database_url.startswith("postgresql")

    @property
    def safe_schema(self) -> str:
        import re

        schema = self.return_db_schema.strip()
        if not re.fullmatch(r"[a-z_][a-z0-9_]*", schema) or schema in ("public", "catalog", "pg_catalog", "information_schema"):
            raise ValueError(f"Refusing unsafe or reserved database schema: {schema!r}")
        return schema

    @property
    def ai_enabled(self) -> bool:
        return bool(self.xai_api_key.strip()) and self.return_price_in > 0 and self.return_price_out > 0

    @property
    def stt_enabled(self) -> bool:
        return bool(self.xai_api_key.strip()) and self.return_stt_usd_per_hour > 0

    @property
    def cloudflare_embeddings_enabled(self) -> bool:
        return bool(self.cf_account_id.strip() and self.cf_api_token.strip())

    @property
    def embeddings_enabled(self) -> bool:
        return self.cloudflare_embeddings_enabled or bool(self.hf_token.strip())

    @property
    def embed_provider(self) -> str:
        if self.cloudflare_embeddings_enabled:
            return "cloudflare"
        if self.hf_token.strip():
            return "huggingface"
        return "none"

    @property
    def cors_origins(self) -> list[str]:
        raw = self.return_cors_origins.strip()
        if raw == "*":
            return ["*"]
        return [o.strip() for o in raw.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
