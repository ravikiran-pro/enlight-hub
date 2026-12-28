import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import get_settings
from app.db.session import get_engine, get_session_factory, init_db
from app.routers import auth, circles, data, guide
from app.services.knowledge import backfill_lesson_embeddings, seed_lessons_if_empty

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    await init_db()
    async with get_session_factory()() as db:
        await seed_lessons_if_empty(db)
        if settings.embeddings_enabled:
            count = await backfill_lesson_embeddings(db)
            if count:
                logger.info("Embedded %d lessons via %s (%s)", count, settings.embed_provider, settings.return_embed_model)
        elif settings.return_env == "production":
            logger.warning("No embeddings provider configured — add CF_ACCOUNT_ID + CF_API_TOKEN in Render.")
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Return API", version="1.0.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=settings.cors_origins != ["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health() -> dict[str, object]:
        db_ok = False
        try:
            async with get_engine().connect() as conn:
                await conn.execute(text("SELECT 1"))
            db_ok = True
        except Exception:
            db_ok = False
        return {
            "ok": db_ok,
            "db": db_ok,
            "ai": settings.ai_enabled,
            "stt": settings.stt_enabled,
            "embeddings": settings.embeddings_enabled,
            "embedProvider": settings.embed_provider,
            "embedModel": settings.return_embed_model,
            "model": settings.return_ai_model,
        }

    app.include_router(auth.router)
    app.include_router(data.router)
    app.include_router(guide.router)
    app.include_router(circles.router)
    return app


app = create_app()
