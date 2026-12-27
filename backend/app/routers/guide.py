import uuid
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.context import build_user_context, context_strings_for_safety
from app.ai.guide import run_guide_chain
from app.ai.stt import transcribe_audio
from app.config import get_settings
from app.db.models import MemoryFactRow, MessageRow, ProfileRow, User, now_ms
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.knowledge import retrieve_for_guide
from app.services.ledger import check_and_increment_rate_limit, reserve_budget, settle_budget
from app.services.safety import needs_care
from app.services.serializers import message_to_dict

router = APIRouter(prefix="/api/guide", tags=["guide"])


class ChatInput(BaseModel):
    question: str = Field(min_length=1, max_length=1200)
    style: str | None = None
    length: str | None = None


@router.get("/messages")
async def get_messages(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rows = (
        await db.execute(select(MessageRow).where(MessageRow.user_id == user.id).order_by(MessageRow.created_at.desc()).limit(60))
    ).scalars().all()
    return {"messages": [message_to_dict(r) for r in reversed(rows)]}


@router.get("/context")
async def get_context(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """Read-only transparency endpoint showing what the always-on Guide uses."""
    return await build_user_context(db, user.id)


@router.post("/chat")
async def chat(
    body: ChatInput,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    settings = get_settings()
    question = body.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail={"error": "empty_question"})

    context = await build_user_context(db, user.id, query=question)

    # Check ALL user-derived strings for danger BEFORE calling the LLM or burning quota.
    if needs_care(question, *context_strings_for_safety(context)):
        return {
            "kind": "care",
            "text": "",
            "question": None,
            "sourceIds": [],
            "suggestedAction": None,
            "extractedFacts": [],
            "provider": "safety",
        }

    # Budget reservation & rate limit run AFTER validation and safety checks.
    limited = await check_and_increment_rate_limit(db, user.id)
    if limited:
        raise HTTPException(status_code=429, detail={"error": limited})

    est_usd = (
        (len(str(context)) + len(question) + 2000) * settings.return_price_in
        + settings.max_output_tokens * settings.return_price_out
    ) / 1_000_000
    reserved = await reserve_budget(db, est_usd) if settings.ai_enabled else 0.0
    if reserved is None:
        raise HTTPException(status_code=503, detail={"error": "month"})

    prof_row = (await db.execute(select(ProfileRow).where(ProfileRow.user_id == user.id))).scalar_one_or_none()
    prof = prof_row.data if prof_row else {}
    avoid = set(prof.get("planRemoved") or [])
    style = body.style or prof.get("helpStyle") or "gentle"
    length = body.length or prof.get("guideLength") or "medium"
    language = prof.get("language") or "en"

    lessons, practices = await retrieve_for_guide(db, question, avoided_practices=avoid)

    try:
        reply, actual_usd = await run_guide_chain(
            question=question,
            style=style,
            length=length,
            language=language,
            context=context,
            lessons=lessons,
            practices=practices,
        )
        if settings.ai_enabled:
            await settle_budget(db, reserved, actual_usd)
    except Exception:
        # Fail closed: keep reserved USD when provider fails unexpectedly.
        raise HTTPException(status_code=502, detail={"error": "model"})

    if reply.get("kind") == "care":
        return reply

    # Persist user message + companion reply.
    t_now = now_ms()
    user_msg = MessageRow(
        id=f"u-{uuid.uuid4().hex[:12]}",
        user_id=user.id,
        role="user",
        content=question,
        created_at=t_now,
        source_ids=[],
        entry_ids=[],
    )
    pattern_map = {p["key"]: p for p in context.get("patterns") or []}
    full_text = "\n\n".join(x for x in [reply["text"], reply.get("question")] if x)
    comp_msg = MessageRow(
        id=f"c-{uuid.uuid4().hex[:12]}",
        user_id=user.id,
        role="companion",
        content=full_text,
        created_at=t_now + 1,
        source_ids=reply.get("sourceIds") or [],
        entry_ids=[eid for sid in (reply.get("sourceIds") or []) if sid in pattern_map for eid in []],
        suggested_action=reply.get("suggestedAction"),
    )
    db.add(user_msg)
    db.add(comp_msg)

    # Auto-persist newly extracted durable facts (deduplicated).
    existing_facts = {
        f.text.strip().lower()
        for f in (await db.execute(select(MemoryFactRow).where(MemoryFactRow.user_id == user.id))).scalars().all()
    }
    saved_facts: list[dict[str, Any]] = []
    for fact_text in reply.get("extractedFacts") or []:
        if fact_text.strip().lower() in existing_facts or needs_care(fact_text):
            continue
        f_row = MemoryFactRow(
            id=f"f-{uuid.uuid4().hex[:10]}",
            user_id=user.id,
            text=fact_text.strip()[:240],
            source="ai",
            created_at=now_ms(),
        )
        db.add(f_row)
        existing_facts.add(f_row.text.lower())
        saved_facts.append({"id": f_row.id, "text": f_row.text, "source": "ai", "createdAt": f_row.created_at})

    await db.commit()
    return {
        **reply,
        "userMessage": message_to_dict(user_msg),
        "companionMessage": message_to_dict(comp_msg),
        "savedFacts": saved_facts,
    }


@router.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Transcribe a voice message via xAI Grok Voice Transcribe (grok-voice-transcribe-2.0)."""
    settings = get_settings()
    if not settings.stt_enabled:
        raise HTTPException(status_code=503, detail={"error": "stt_off"})

    audio = await file.read()
    if not audio or len(audio) > settings.max_audio_bytes:
        raise HTTPException(status_code=413 if len(audio) > settings.max_audio_bytes else 400, detail={"error": "audio_size"})

    limited = await check_and_increment_rate_limit(db, user.id, count_daily=False)
    if limited:
        raise HTTPException(status_code=429, detail={"error": limited})

    # Reserve ~2 min worst-case audio cost ($0.10/hr -> $0.0033)
    reserved = await reserve_budget(db, (120.0 / 3600.0) * settings.return_stt_usd_per_hour)
    if reserved is None:
        raise HTTPException(status_code=503, detail={"error": "month"})

    try:
        text, duration = await transcribe_audio(
            audio_bytes=audio,
            filename=file.filename or "voice.m4a",
            content_type=file.content_type or "audio/mp4",
            language=language,
        )
        await settle_budget(db, reserved, (duration / 3600.0) * settings.return_stt_usd_per_hour)
    except Exception:
        raise HTTPException(status_code=502, detail={"error": "stt_failed"})

    return {"text": text, "durationSec": round(duration), "care": needs_care(text)}
