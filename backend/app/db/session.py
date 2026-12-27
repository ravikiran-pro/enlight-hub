from collections.abc import AsyncIterator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings
from app.db.models import Base

_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def get_engine() -> AsyncEngine:
    global _engine
    if _engine is None:
        settings = get_settings()
        kwargs: dict[str, object] = {"future": True}
        if settings.is_postgres:
            schema = settings.safe_schema
            kwargs["pool_pre_ping"] = True
            # Isolate EVERY Return query/table strictly inside `return_app` (never touching `public` or `catalog`).
            kwargs["connect_args"] = {"server_settings": {"search_path": f"{schema},public"}}
        _engine = create_async_engine(settings.normalized_database_url, **kwargs)
    return _engine


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    global _session_factory
    if _session_factory is None:
        _session_factory = async_sessionmaker(get_engine(), expire_on_commit=False)
    return _session_factory


async def init_db(engine: AsyncEngine | None = None) -> None:
    eng = engine or get_engine()
    settings = get_settings()
    async with eng.begin() as conn:
        if eng.dialect.name == "postgresql":
            schema = settings.safe_schema
            await conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
            await conn.execute(text(f'SET LOCAL search_path TO "{schema}", public'))
            # Install pgvector inside Return's schema when possible so `public` stays untouched.
            try:
                await conn.execute(text(f'CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA "{schema}"'))
            except Exception:
                await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncIterator[AsyncSession]:
    factory = get_session_factory()
    async with factory() as session:
        yield session
