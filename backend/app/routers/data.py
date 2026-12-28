import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    CueEventRow,
    DayCheckRow,
    DecisionRow,
    EntryRow,
    ExperimentRow,
    LessonRow,
    MemoryFactRow,
    MessageRow,
    ProfileRow,
    RemindersRow,
    RetreatRow,
    ReviewViewRow,
    RevisitRow,
    RoutineRow,
    SessionRow,
    UsageRow,
    User,
    VoiceNoteRow,
    now_ms,
)
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.embeddings import embed_text
from app.services.patterns import derive_patterns
from app.services.serializers import (
    DEFAULT_JOURNAL_REMINDERS,
    DEFAULT_MEDITATION_REMINDERS,
    DEFAULT_PROFILE,
    DEFAULT_REMINDERS,
    cue_to_dict,
    day_check_to_dict,
    decision_to_dict,
    entry_to_dict,
    experiment_to_dict,
    fact_to_dict,
    lesson_to_dict,
    message_to_dict,
    review_to_dict,
    revisit_to_dict,
    routine_to_dict,
    session_to_dict,
    usage_to_dict,
    voice_to_dict,
)

router = APIRouter(prefix="/api", tags=["data"])

REMOVED_REPLY = "This reply was removed because it used a moment you deleted."
EDITED_REPLY = "This reply was removed because you changed a moment it used."
CORRECTED_REPLY = "This reply was removed because you corrected the pattern it used."


async def _clear_replies_using(db: AsyncSession, user_id: str, entry_id: str, notice: str) -> None:
    msgs = (await db.execute(select(MessageRow).where(MessageRow.user_id == user_id, MessageRow.role == "companion"))).scalars().all()
    for m in msgs:
        used = m.entry_ids or []
        legacy = len(used) == 0 and any("->" in s for s in (m.source_ids or []))
        if entry_id in used or legacy:
            m.content = notice
            m.source_ids = []
            m.entry_ids = []
            m.suggested_action = None


async def _clear_replies_pattern(db: AsyncSession, user_id: str, key: str) -> None:
    msgs = (await db.execute(select(MessageRow).where(MessageRow.user_id == user_id, MessageRow.role == "companion"))).scalars().all()
    for m in msgs:
        if key in (m.source_ids or []):
            m.content = CORRECTED_REPLY
            m.source_ids = []
            m.entry_ids = []
            m.suggested_action = None


@router.get("/bootstrap")
async def bootstrap(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    prof = (await db.execute(select(ProfileRow).where(ProfileRow.user_id == user.id))).scalar_one_or_none()
    rem = (await db.execute(select(RemindersRow).where(RemindersRow.user_id == user.id))).scalar_one_or_none()
    entries = (
        await db.execute(select(EntryRow).where(EntryRow.user_id == user.id, EntryRow.deleted.is_(False)).order_by(EntryRow.created_at.desc()))
    ).scalars().all()
    sessions = (await db.execute(select(SessionRow).where(SessionRow.user_id == user.id).order_by(SessionRow.ended_at.desc()))).scalars().all()
    decisions = (await db.execute(select(DecisionRow).where(DecisionRow.user_id == user.id))).scalars().all()
    day_checks = (await db.execute(select(DayCheckRow).where(DayCheckRow.user_id == user.id).order_by(DayCheckRow.day_key.desc()))).scalars().all()
    cues = (await db.execute(select(CueEventRow).where(CueEventRow.user_id == user.id).order_by(CueEventRow.planned_at.desc()))).scalars().all()
    experiments = (await db.execute(select(ExperimentRow).where(ExperimentRow.user_id == user.id).order_by(ExperimentRow.created_at.desc()))).scalars().all()
    reviews = (await db.execute(select(ReviewViewRow).where(ReviewViewRow.user_id == user.id).order_by(ReviewViewRow.week_key.desc()))).scalars().all()
    revisits = (await db.execute(select(RevisitRow).where(RevisitRow.user_id == user.id).order_by(RevisitRow.created_at.desc()))).scalars().all()
    routines = (await db.execute(select(RoutineRow).where(RoutineRow.user_id == user.id).order_by(RoutineRow.created_at))).scalars().all()
    usage = (await db.execute(select(UsageRow).where(UsageRow.user_id == user.id).order_by(UsageRow.day_key.desc(), UsageRow.minutes.desc()))).scalars().all()
    facts = (await db.execute(select(MemoryFactRow).where(MemoryFactRow.user_id == user.id).order_by(MemoryFactRow.created_at))).scalars().all()
    retreat = (await db.execute(select(RetreatRow).where(RetreatRow.user_id == user.id))).scalar_one_or_none()
    voices = (await db.execute(select(VoiceNoteRow).where(VoiceNoteRow.user_id == user.id).order_by(VoiceNoteRow.created_at))).scalars().all()
    messages = (
        await db.execute(select(MessageRow).where(MessageRow.user_id == user.id).order_by(MessageRow.created_at.desc()).limit(60))
    ).scalars().all()

    return {
        "account": {"userId": user.id, "identifier": user.identifier, "hasAccount": bool(user.identifier and user.password_hash)},
        "profile": {**DEFAULT_PROFILE, **(prof.data if prof else {})},
        "reminders": {**DEFAULT_REMINDERS, **(rem.data if rem else {})},
        "journalReminders": {**DEFAULT_JOURNAL_REMINDERS, **(rem.journal_reminders if rem else {})},
        "meditationReminders": {**DEFAULT_MEDITATION_REMINDERS, **(rem.meditation_reminders if rem else {})},
        "entries": [entry_to_dict(r) for r in entries],
        "sessions": [session_to_dict(r) for r in sessions],
        "decisions": [decision_to_dict(r) for r in decisions],
        "dayChecks": [day_check_to_dict(r) for r in day_checks],
        "cues": [cue_to_dict(r) for r in cues],
        "experiments": [experiment_to_dict(r) for r in experiments],
        "reviews": [review_to_dict(r) for r in reviews],
        "revisits": [revisit_to_dict(r) for r in revisits],
        "routines": [routine_to_dict(r) for r in routines],
        "usage": [usage_to_dict(r) for r in usage],
        "facts": [fact_to_dict(r) for r in facts],
        "retreat": retreat.data if retreat else None,
        "voices": [voice_to_dict(r) for r in voices],
        "messages": [message_to_dict(r) for r in reversed(messages)],
        "sampleCount": sum(1 for e in entries if e.sample),
    }


@router.put("/profile")
async def save_profile(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    row = (await db.execute(select(ProfileRow).where(ProfileRow.user_id == user.id))).scalar_one_or_none()
    merged = {**DEFAULT_PROFILE, **body}
    if row is None:
        row = ProfileRow(user_id=user.id, data=merged, updated_at=now_ms())
        db.add(row)
    else:
        row.data = merged
        row.updated_at = now_ms()
    await db.commit()
    return merged


@router.put("/reminders")
async def save_reminders(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    row = (await db.execute(select(RemindersRow).where(RemindersRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        row = RemindersRow(
            user_id=user.id,
            data=dict(DEFAULT_REMINDERS),
            journal_reminders=dict(DEFAULT_JOURNAL_REMINDERS),
            meditation_reminders=dict(DEFAULT_MEDITATION_REMINDERS),
            updated_at=now_ms(),
        )
        db.add(row)
    if "reminders" in body:
        row.data = {**DEFAULT_REMINDERS, **body["reminders"]}
    if "journalReminders" in body:
        row.journal_reminders = {**DEFAULT_JOURNAL_REMINDERS, **body["journalReminders"]}
    if "meditationReminders" in body:
        row.meditation_reminders = {**DEFAULT_MEDITATION_REMINDERS, **body["meditationReminders"]}
    row.updated_at = now_ms()
    await db.commit()
    return {
        "reminders": row.data,
        "journalReminders": row.journal_reminders,
        "meditationReminders": row.meditation_reminders,
    }


# --- Entries ---

def _apply_entry(row: EntryRow, e: dict[str, Any], edited_at: int | None = None) -> None:
    row.kind = str(e.get("kind") or "incident")
    row.created_at = int(e.get("createdAt") or now_ms())
    row.day_key = str(e.get("dayKey") or datetime.now(UTC).strftime("%Y-%m-%d"))
    row.situation = str(e.get("situation") or "")
    row.feeling = str(e.get("feeling") or "")
    row.thought = str(e.get("thought") or "")
    row.action = str(e.get("action") or "")
    row.consequence = str(e.get("consequence") or "")
    row.intention = str(e.get("intention") or "")
    row.tags = list(e.get("tags") or [])
    row.source = str(e.get("source") or "user")
    row.practice_id = e.get("practiceId")
    row.usefulness = e.get("usefulness")
    row.difficulty = e.get("difficulty")
    row.deleted = bool(e.get("deleted", False))
    row.sample = bool(e.get("sample", False))
    row.planned = bool(e.get("planned", False))
    row.next_step = e.get("nextStep")
    row.next_place = str(e.get("nextPlace") or "")
    row.noticed_when = e.get("noticedWhen")
    row.prompted = e.get("prompted")
    row.muted_tags = list(e.get("mutedTags") or [])
    row.body_marks = dict(e.get("bodyMarks") or {})
    row.part_order = list(e.get("partOrder") or [])
    row.edited_at = edited_at if edited_at is not None else e.get("editedAt")


async def _reembed_entry(db: AsyncSession, row: EntryRow) -> None:
    """Embed an entry's typed fields plus any attached voice note transcripts."""
    if row.sample or row.kind == "screen_time" or "dream" in (row.tags or []):
        row.embedding = None
        return
    transcripts = (
        await db.execute(select(VoiceNoteRow.transcript).where(VoiceNoteRow.entry_id == row.id, VoiceNoteRow.user_id == row.user_id))
    ).scalars().all()
    parts = [row.feeling, row.situation, row.action, row.thought, row.consequence, *(t for t in transcripts if t and t.strip())]
    text_for_vec = " ".join(p.strip() for p in parts if p and p.strip()).strip()
    if text_for_vec:
        row.embedding = await embed_text(text_for_vec, role="passage")
    else:
        row.embedding = None


@router.post("/entries")
async def create_entry(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    eid = str(body.get("id") or f"e-{uuid.uuid4().hex[:12]}")
    existing = (await db.execute(select(EntryRow).where(EntryRow.id == eid, EntryRow.user_id == user.id))).scalar_one_or_none()
    if existing:
        row = existing
    else:
        row = EntryRow(id=eid, user_id=user.id, kind="incident", created_at=now_ms(), day_key=datetime.now(UTC).strftime("%Y-%m-%d"))
        db.add(row)
    _apply_entry(row, body)
    await db.flush()
    await _reembed_entry(db, row)
    await db.commit()
    return entry_to_dict(row)


@router.put("/entries/{entry_id}")
async def update_entry(entry_id: str, body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    row = (await db.execute(select(EntryRow).where(EntryRow.id == entry_id, EntryRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail={"error": "not_found"})
    _apply_entry(row, body, edited_at=now_ms())
    await _reembed_entry(db, row)
    await _clear_replies_using(db, user.id, entry_id, EDITED_REPLY)
    await db.commit()
    return entry_to_dict(row)


@router.delete("/entries/{entry_id}")
async def delete_entry(entry_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    await db.execute(delete(EntryRow).where(EntryRow.id == entry_id, EntryRow.user_id == user.id))
    await _clear_replies_using(db, user.id, entry_id, REMOVED_REPLY)
    await db.commit()
    return {"ok": True}


@router.delete("/entries/sample/all")
async def clear_sample(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    sample_ids = (
        await db.execute(select(EntryRow.id).where(EntryRow.user_id == user.id, EntryRow.sample.is_(True)))
    ).scalars().all()
    for sid in sample_ids:
        await _clear_replies_using(db, user.id, sid, REMOVED_REPLY)
    await db.execute(delete(EntryRow).where(EntryRow.user_id == user.id, EntryRow.sample.is_(True)))
    await db.execute(delete(SessionRow).where(SessionRow.user_id == user.id, SessionRow.id.like("sample-%")))
    await db.execute(delete(DecisionRow).where(DecisionRow.user_id == user.id, DecisionRow.key.like("sample-%")))
    await db.commit()
    return {"ok": True}


# --- Sessions ---

@router.post("/sessions")
async def save_session(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    sid = str(body.get("id") or f"s-{uuid.uuid4().hex[:12]}")
    row = (await db.execute(select(SessionRow).where(SessionRow.id == sid, SessionRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        row = SessionRow(id=sid, user_id=user.id, practice_id="", started_at=now_ms(), ended_at=now_ms(), status="completed")
        db.add(row)
    row.practice_id = str(body.get("practiceId") or "")
    row.started_at = int(body.get("startedAt") or now_ms())
    row.ended_at = int(body.get("endedAt") or now_ms())
    row.planned_sec = int(body.get("plannedSec") or 0)
    row.actual_sec = int(body.get("actualSec") or 0)
    row.status = str(body.get("status") or "completed")
    row.note = str(body.get("note") or "")
    row.star = bool(body.get("star", False))
    row.urge_before = body.get("urgeBefore")
    row.urge_after = body.get("urgeAfter")
    row.stop_reason = body.get("stopReason")
    row.taps = int(body.get("taps") or 0)
    row.labels = list(body.get("labels") or [])
    row.carried = body.get("carried")
    row.approach = body.get("approach")
    row.strain = body.get("strain")
    row.feeling_before = str(body.get("feelingBefore") or "")
    row.feeling_after = str(body.get("feelingAfter") or "")
    tech = str(body.get("technique") or "").strip()[:80]
    row.technique = tech or None
    row.in_map = bool(body.get("inMap", True))
    await db.commit()
    return session_to_dict(row)


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    await db.execute(delete(SessionRow).where(SessionRow.id == session_id, SessionRow.user_id == user.id))
    await db.commit()
    return {"ok": True}


# --- Cues, Day Checks, Experiments, Decisions, Reviews, Revisits, Routines, Retreat, Usage ---

@router.post("/cues/sync")
async def sync_cues(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    now = int(body.get("now") or now_ms())
    cues = body.get("cues") or []
    await db.execute(
        delete(CueEventRow).where(
            CueEventRow.user_id == user.id,
            CueEventRow.planned_at > now,
            CueEventRow.answer.is_(None),
        )
    )
    existing = set((await db.execute(select(CueEventRow.id).where(CueEventRow.user_id == user.id))).scalars().all())
    for c in cues:
        cid = str(c.get("id") or "")
        if not cid or cid in existing:
            continue
        db.add(
            CueEventRow(
                id=cid,
                user_id=user.id,
                planned_at=int(c.get("plannedAt") or now),
                day_key=str(c.get("dayKey") or ""),
                kind=str(c.get("kind") or "cue"),
                practice_id=str(c.get("practiceId") or ""),
            )
        )
    await db.commit()
    return {"ok": True}


@router.post("/cues/answer")
async def answer_cue(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    cid = str(body.get("id") or "")
    ans = str(body.get("answer") or "")
    row = (await db.execute(select(CueEventRow).where(CueEventRow.id == cid, CueEventRow.user_id == user.id))).scalar_one_or_none()
    if row and (row.answer is None or row.answer in ("later", "opened")):
        row.answer = ans
        row.answered_at = int(body.get("answeredAt") or now_ms())
        await db.commit()
    return {"ok": True}


@router.post("/day-checks")
async def save_day_check(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    day_key = str(body.get("dayKey") or datetime.now(UTC).strftime("%Y-%m-%d"))
    row = (await db.execute(select(DayCheckRow).where(DayCheckRow.user_id == user.id, DayCheckRow.day_key == day_key))).scalar_one_or_none()
    if row is None:
        row = DayCheckRow(user_id=user.id, day_key=day_key, data=body, created_at=int(body.get("createdAt") or now_ms()))
        db.add(row)
    else:
        row.data = body
    await db.commit()
    return day_check_to_dict(row)


@router.post("/experiments")
async def save_experiment(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    xid = str(body.get("id") or f"exp-{uuid.uuid4().hex[:10]}")
    row = (await db.execute(select(ExperimentRow).where(ExperimentRow.id == xid, ExperimentRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        row = ExperimentRow(id=xid, user_id=user.id, data=body, created_at=int(body.get("createdAt") or now_ms()))
        db.add(row)
    else:
        row.data = body
    await db.commit()
    return experiment_to_dict(row)


@router.put("/decisions/{key:path}")
async def save_decision(key: str, body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    row = (await db.execute(select(DecisionRow).where(DecisionRow.user_id == user.id, DecisionRow.key == key))).scalar_one_or_none()
    prev_wording = row.wording if row else ""
    if row is None:
        row = DecisionRow(user_id=user.id, key=key, status="suggested", wording="", exception_ids=[], updated_at=now_ms())
        db.add(row)
    if "status" in body:
        row.status = str(body["status"])
    if "wording" in body:
        row.wording = str(body["wording"] or "")
    if "exceptionIds" in body:
        row.exception_ids = list(body["exceptionIds"] or [])
    if "firstMoment" in body:
        row.first_moment = body["firstMoment"]
    row.updated_at = now_ms()
    if row.status == "rejected" or row.wording != prev_wording:
        await _clear_replies_pattern(db, user.id, key)
    await db.commit()
    return decision_to_dict(row)


@router.post("/reviews")
async def save_review(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    wk = str(body.get("weekKey") or "")
    row = (await db.execute(select(ReviewViewRow).where(ReviewViewRow.user_id == user.id, ReviewViewRow.week_key == wk))).scalar_one_or_none()
    if row is None:
        row = ReviewViewRow(user_id=user.id, week_key=wk, data=body, created_at=int(body.get("createdAt") or now_ms()))
        db.add(row)
    else:
        row.data = body
    await db.commit()
    return review_to_dict(row)


@router.post("/revisits")
async def save_revisit(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    tid = str(body.get("targetId") or "")
    row = (await db.execute(select(RevisitRow).where(RevisitRow.user_id == user.id, RevisitRow.target_id == tid))).scalar_one_or_none()
    if row is None:
        row = RevisitRow(user_id=user.id, target_id=tid, data=body, created_at=int(body.get("createdAt") or now_ms()))
        db.add(row)
    else:
        row.data = body
    await db.commit()
    return revisit_to_dict(row)


@router.post("/routines")
async def save_routine(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rid = str(body.get("id") or f"rt-{uuid.uuid4().hex[:10]}")
    row = (await db.execute(select(RoutineRow).where(RoutineRow.id == rid, RoutineRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        row = RoutineRow(id=rid, user_id=user.id, name=str(body.get("name") or ""), steps=list(body.get("steps") or []), created_at=int(body.get("createdAt") or now_ms()))
        db.add(row)
    else:
        row.name = str(body.get("name") or "")
        row.steps = list(body.get("steps") or [])
    await db.commit()
    return routine_to_dict(row)


@router.delete("/routines/{routine_id}")
async def delete_routine(routine_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    await db.execute(delete(RoutineRow).where(RoutineRow.id == routine_id, RoutineRow.user_id == user.id))
    await db.commit()
    return {"ok": True}


@router.put("/retreat")
async def save_retreat(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    row = (await db.execute(select(RetreatRow).where(RetreatRow.user_id == user.id))).scalar_one_or_none()
    val = body.get("retreat")
    if row is None:
        row = RetreatRow(user_id=user.id, data=val, updated_at=now_ms())
        db.add(row)
    else:
        row.data = val
        row.updated_at = now_ms()
    await db.commit()
    return {"retreat": row.data}


@router.post("/usage")
async def save_usage(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    rows = body.get("rows") or []
    days = {str(r.get("dayKey")) for r in rows if r.get("dayKey")}
    for day in days:
        await db.execute(delete(UsageRow).where(UsageRow.user_id == user.id, UsageRow.day_key == day))
    for r in rows:
        db.add(
            UsageRow(
                user_id=user.id,
                day_key=str(r["dayKey"]),
                app=str(r["app"]),
                label=str(r.get("label") or r["app"]),
                minutes=int(r.get("minutes") or 0),
                opens=int(r.get("opens") or 0),
            )
        )
    await db.commit()
    return {"ok": True}


@router.delete("/usage")
async def clear_usage(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    await db.execute(delete(UsageRow).where(UsageRow.user_id == user.id))
    await db.commit()
    return {"ok": True}


# --- Map, Lessons, Memory ---

@router.get("/map")
async def get_map(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    entries = (await db.execute(select(EntryRow).where(EntryRow.user_id == user.id, EntryRow.deleted.is_(False)))).scalars().all()
    decisions = (await db.execute(select(DecisionRow).where(DecisionRow.user_id == user.id))).scalars().all()
    return {"patterns": derive_patterns([entry_to_dict(e) for e in entries], [decision_to_dict(d) for d in decisions])}


@router.get("/lessons")
async def list_lessons(drafts: bool = Query(default=False), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rows = (await db.execute(select(LessonRow))).scalars().all()
    visible = [r for r in rows if drafts or r.attribution == "Return" or r.approved_by]
    return {"lessons": [lesson_to_dict(r) for r in visible]}


class VoiceInput(BaseModel):
    id: str | None = None
    entryId: str = Field(min_length=1, max_length=128)
    file: str = Field(default="", max_length=255)
    seconds: int = Field(default=0, ge=0, le=3600)
    transcript: str = Field(default="", max_length=4000)
    createdAt: int | None = None


@router.post("/voices")
async def save_voice(body: VoiceInput, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    entry = (await db.execute(select(EntryRow).where(EntryRow.id == body.entryId, EntryRow.user_id == user.id))).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=404, detail={"error": "entry_not_found"})
    vid = body.id or f"v-{uuid.uuid4().hex[:10]}"
    row = (await db.execute(select(VoiceNoteRow).where(VoiceNoteRow.id == vid, VoiceNoteRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        row = VoiceNoteRow(
            id=vid,
            user_id=user.id,
            entry_id=body.entryId,
            file=body.file,
            seconds=body.seconds,
            transcript=body.transcript.strip(),
            created_at=body.createdAt or now_ms(),
        )
        db.add(row)
    else:
        row.file = body.file or row.file
        row.seconds = body.seconds or row.seconds
        row.transcript = body.transcript.strip()
    await db.flush()
    await _reembed_entry(db, entry)
    await db.commit()
    return voice_to_dict(row)


@router.delete("/voices/{voice_id}")
async def delete_voice(voice_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    existing = (await db.execute(select(VoiceNoteRow).where(VoiceNoteRow.id == voice_id, VoiceNoteRow.user_id == user.id))).scalar_one_or_none()
    if existing is not None:
        entry = (await db.execute(select(EntryRow).where(EntryRow.id == existing.entry_id, EntryRow.user_id == user.id))).scalar_one_or_none()
        await db.delete(existing)
        await db.flush()
        if entry is not None:
            await _reembed_entry(db, entry)
        await db.commit()
    return {"ok": True}


class FactInput(BaseModel):
    id: str | None = None
    text: str = Field(min_length=1, max_length=300)


@router.get("/memory")
async def list_memory(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rows = (await db.execute(select(MemoryFactRow).where(MemoryFactRow.user_id == user.id).order_by(MemoryFactRow.created_at.desc()))).scalars().all()
    return {"facts": [fact_to_dict(r) for r in rows]}


@router.post("/memory")
async def save_fact(body: FactInput, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    fid = body.id or f"f-{uuid.uuid4().hex[:10]}"
    row = (await db.execute(select(MemoryFactRow).where(MemoryFactRow.id == fid, MemoryFactRow.user_id == user.id))).scalar_one_or_none()
    if row is None:
        row = MemoryFactRow(id=fid, user_id=user.id, text=body.text.strip(), source="user", created_at=now_ms())
        db.add(row)
    else:
        row.text = body.text.strip()
    await db.commit()
    return fact_to_dict(row)


@router.delete("/memory/{fact_id}")
async def delete_fact(fact_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    await db.execute(delete(MemoryFactRow).where(MemoryFactRow.id == fact_id, MemoryFactRow.user_id == user.id))
    await db.commit()
    return {"ok": True}


# --- Export / Restore (strict validation; never wipes on malformed payload) ---

@router.get("/export")
async def export_data(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    data = await bootstrap(user=user, db=db)
    data.pop("account", None)
    return {"app": "return", "format": 2, "exportedAt": datetime.now(UTC).isoformat(), "data": data}


@router.post("/restore")
async def restore_data(body: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    if body.get("app") != "return" or not isinstance(body.get("data"), dict):
        raise HTTPException(status_code=400, detail={"error": "invalid_backup"})
    payload = body["data"]
    list_keys = (
        "entries",
        "sessions",
        "decisions",
        "dayChecks",
        "cues",
        "experiments",
        "reviews",
        "revisits",
        "routines",
        "usage",
        "facts",
        "voices",
        "messages",
    )
    for key in list_keys:
        if key in payload and not isinstance(payload[key], list):
            raise HTTPException(status_code=400, detail={"error": f"bad_{key}"})
    for key in ("profile", "reminders", "journalReminders", "meditationReminders"):
        if key in payload and payload[key] is not None and not isinstance(payload[key], dict):
            raise HTTPException(status_code=400, detail={"error": f"bad_{key}"})
    if "retreat" in payload and payload["retreat"] is not None and not isinstance(payload["retreat"], dict):
        raise HTTPException(status_code=400, detail={"error": "bad_retreat"})

    # Clear all user-owned rows atomically inside this transaction before inserting.
    for model in (
        VoiceNoteRow,
        EntryRow,
        SessionRow,
        CueEventRow,
        DayCheckRow,
        ExperimentRow,
        DecisionRow,
        ReviewViewRow,
        RevisitRow,
        RoutineRow,
        UsageRow,
        RetreatRow,
        MemoryFactRow,
        MessageRow,
    ):
        await db.execute(delete(model).where(model.user_id == user.id))

    if isinstance(payload.get("profile"), dict):
        prof = (await db.execute(select(ProfileRow).where(ProfileRow.user_id == user.id))).scalar_one_or_none()
        merged_prof = {**DEFAULT_PROFILE, **payload["profile"]}
        if prof:
            prof.data = merged_prof
            prof.updated_at = now_ms()
        else:
            db.add(ProfileRow(user_id=user.id, data=merged_prof, updated_at=now_ms()))

    if isinstance(payload.get("reminders"), dict) or isinstance(payload.get("journalReminders"), dict) or isinstance(payload.get("meditationReminders"), dict):
        rem = (await db.execute(select(RemindersRow).where(RemindersRow.user_id == user.id))).scalar_one_or_none()
        merged_rem = {**DEFAULT_REMINDERS, **(payload.get("reminders") or {})}
        merged_jr = {**DEFAULT_JOURNAL_REMINDERS, **(payload.get("journalReminders") or {})}
        merged_mr = {**DEFAULT_MEDITATION_REMINDERS, **(payload.get("meditationReminders") or {})}
        if rem:
            rem.data = merged_rem
            rem.journal_reminders = merged_jr
            rem.meditation_reminders = merged_mr
            rem.updated_at = now_ms()
        else:
            db.add(RemindersRow(user_id=user.id, data=merged_rem, journal_reminders=merged_jr, meditation_reminders=merged_mr, updated_at=now_ms()))

    async def _safe_id(model: Any, raw_id: str, prefix: str) -> str:
        taken = (await db.execute(select(model.id).where(model.id == raw_id))).scalar_one_or_none()
        return f"{prefix}-{uuid.uuid4().hex[:12]}" if taken is not None else raw_id

    entry_id_map: dict[str, str] = {}
    for e in payload.get("entries", []):
        if isinstance(e, dict) and e.get("id"):
            orig_eid = str(e["id"])
            eid = await _safe_id(EntryRow, orig_eid, "e")
            r = EntryRow(id=eid, user_id=user.id, kind="incident", created_at=now_ms(), day_key="")
            _apply_entry(r, {**e, "id": eid})
            db.add(r)
            entry_id_map[orig_eid] = eid
    await db.flush()

    for v in payload.get("voices", []):
        orig_eid = str(v.get("entryId") or "") if isinstance(v, dict) else ""
        if isinstance(v, dict) and v.get("id") and orig_eid in entry_id_map:
            vid = await _safe_id(VoiceNoteRow, str(v["id"]), "v")
            db.add(
                VoiceNoteRow(
                    id=vid,
                    user_id=user.id,
                    entry_id=entry_id_map[orig_eid],
                    file=str(v.get("file") or ""),
                    seconds=int(v.get("seconds") or 0),
                    transcript=str(v.get("transcript") or ""),
                    created_at=int(v.get("createdAt") or now_ms()),
                )
            )

    for s in payload.get("sessions", []):
        if isinstance(s, dict) and s.get("id"):
            sid = await _safe_id(SessionRow, str(s["id"]), "s")
            db.add(
                SessionRow(
                    id=sid,
                    user_id=user.id,
                    practice_id=str(s.get("practiceId") or ""),
                    started_at=int(s.get("startedAt") or now_ms()),
                    ended_at=int(s.get("endedAt") or now_ms()),
                    planned_sec=int(s.get("plannedSec") or 0),
                    actual_sec=int(s.get("actualSec") or 0),
                    status=str(s.get("status") or "completed"),
                    note=str(s.get("note") or ""),
                    star=bool(s.get("star", False)),
                    urge_before=s.get("urgeBefore"),
                    urge_after=s.get("urgeAfter"),
                    stop_reason=s.get("stopReason"),
                    taps=int(s.get("taps") or 0),
                    labels=list(s.get("labels") or []),
                    carried=s.get("carried"),
                    approach=s.get("approach"),
                    strain=s.get("strain"),
                    feeling_before=str(s.get("feelingBefore") or ""),
                    feeling_after=str(s.get("feelingAfter") or ""),
                    technique=str(s.get("technique") or "").strip()[:80] or None,
                    in_map=bool(s.get("inMap", True)),
                )
            )

    for c in payload.get("cues", []):
        if isinstance(c, dict) and c.get("id"):
            cid = await _safe_id(CueEventRow, str(c["id"]), "c")
            db.add(
                CueEventRow(
                    id=cid,
                    user_id=user.id,
                    planned_at=int(c.get("plannedAt") or now_ms()),
                    day_key=str(c.get("dayKey") or ""),
                    kind=str(c.get("kind") or "cue"),
                    practice_id=str(c.get("practiceId") or ""),
                    answer=c.get("answer"),
                    answered_at=int(c["answeredAt"]) if c.get("answeredAt") is not None else None,
                )
            )

    for d in payload.get("dayChecks", []):
        if isinstance(d, dict) and d.get("dayKey"):
            db.add(DayCheckRow(user_id=user.id, day_key=str(d["dayKey"]), data=d, created_at=int(d.get("createdAt") or now_ms())))

    for x in payload.get("experiments", []):
        if isinstance(x, dict) and x.get("id"):
            xid = await _safe_id(ExperimentRow, str(x["id"]), "x")
            db.add(ExperimentRow(id=xid, user_id=user.id, data={**x, "id": xid}, created_at=int(x.get("createdAt") or now_ms())))

    for dec in payload.get("decisions", []):
        if isinstance(dec, dict) and dec.get("key"):
            db.add(
                DecisionRow(
                    user_id=user.id,
                    key=str(dec["key"]),
                    status=str(dec.get("status") or "suggested"),
                    wording=str(dec.get("wording") or ""),
                    exception_ids=[entry_id_map.get(str(eid), str(eid)) for eid in (dec.get("exceptionIds") or [])],
                    first_moment=dec.get("firstMoment"),
                    updated_at=int(dec.get("updatedAt") or now_ms()),
                )
            )

    for rev in payload.get("reviews", []):
        if isinstance(rev, dict) and rev.get("weekKey"):
            db.add(ReviewViewRow(user_id=user.id, week_key=str(rev["weekKey"]), data=rev, created_at=int(rev.get("createdAt") or now_ms())))

    for rv in payload.get("revisits", []):
        if isinstance(rv, dict) and rv.get("targetId"):
            tid = entry_id_map.get(str(rv["targetId"]), str(rv["targetId"]))
            db.add(RevisitRow(user_id=user.id, target_id=tid, data={**rv, "targetId": tid}, created_at=int(rv.get("createdAt") or now_ms())))

    for rt in payload.get("routines", []):
        if isinstance(rt, dict) and rt.get("id"):
            rtid = await _safe_id(RoutineRow, str(rt["id"]), "rt")
            db.add(
                RoutineRow(
                    id=rtid,
                    user_id=user.id,
                    name=str(rt.get("name") or ""),
                    steps=list(rt.get("steps") or []),
                    created_at=int(rt.get("createdAt") or now_ms()),
                )
            )

    for u in payload.get("usage", []):
        if isinstance(u, dict) and u.get("dayKey") and u.get("app"):
            db.add(
                UsageRow(
                    user_id=user.id,
                    day_key=str(u["dayKey"]),
                    app=str(u["app"]),
                    label=str(u.get("label") or u["app"]),
                    minutes=int(u.get("minutes") or 0),
                    opens=int(u.get("opens") or 0),
                )
            )

    if isinstance(payload.get("retreat"), dict):
        db.add(RetreatRow(user_id=user.id, data=payload["retreat"], updated_at=now_ms()))

    for f in payload.get("facts", []):
        if isinstance(f, dict) and f.get("text"):
            raw_fid = str(f.get("id") or f"f-{uuid.uuid4().hex[:10]}")
            fid = await _safe_id(MemoryFactRow, raw_fid, "f")
            db.add(
                MemoryFactRow(
                    id=fid,
                    user_id=user.id,
                    text=str(f["text"])[:300],
                    source=str(f.get("source") or "user"),
                    created_at=int(f.get("createdAt") or now_ms()),
                )
            )

    for m in payload.get("messages", []):
        if isinstance(m, dict) and m.get("id") and m.get("content"):
            mid = await _safe_id(MessageRow, str(m["id"]), "m")
            db.add(
                MessageRow(
                    id=mid,
                    user_id=user.id,
                    role="user" if m.get("role") == "user" else "companion",
                    content=str(m["content"]),
                    created_at=int(m.get("createdAt") or now_ms()),
                    source_ids=list(m.get("sourceIds") or []),
                    entry_ids=[entry_id_map.get(str(eid), str(eid)) for eid in (m.get("entryIds") or [])],
                    suggested_action=m.get("suggestedAction"),
                )
            )

    await db.commit()
    return {"ok": True}
