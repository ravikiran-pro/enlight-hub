import time
from collections import Counter
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    CueEventRow,
    DecisionRow,
    EntryRow,
    ExperimentRow,
    MemoryFactRow,
    MessageRow,
    ProfileRow,
    RemindersRow,
    SessionRow,
    VoiceNoteRow,
)
from app.services.embeddings import cosine_similarity, embed_text
from app.services.patterns import derive_patterns
from app.services.serializers import decision_to_dict, entry_to_dict


def _safe_clip(text: str, limit: int = 240) -> str:
    s = " ".join((text or "").split())
    return s if len(s) <= limit else s[: limit - 1] + "…"


async def build_user_context(
    db: AsyncSession,
    user_id: str,
    now_ms: int | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    """Always-on compact context snapshot feeding the LangChain AI Guide."""
    now = now_ms if now_ms is not None else int(time.time() * 1000)
    seven_days = now - 7 * 86_400_000
    fourteen_days = now - 14 * 86_400_000

    profile_row = (await db.execute(select(ProfileRow).where(ProfileRow.user_id == user_id))).scalar_one_or_none()
    profile = profile_row.data if profile_row else {}

    rem_row = (await db.execute(select(RemindersRow).where(RemindersRow.user_id == user_id))).scalar_one_or_none()
    reminders = rem_row.data if rem_row else {}
    journal_rem = rem_row.journal_reminders if rem_row else {}
    meditation_rem = rem_row.meditation_reminders if rem_row else {}

    entries_rows = (
        await db.execute(
            select(EntryRow)
            .where(EntryRow.user_id == user_id, EntryRow.deleted.is_(False))
            .order_by(EntryRow.created_at.desc())
            .limit(80)
        )
    ).scalars().all()
    decisions_rows = (await db.execute(select(DecisionRow).where(DecisionRow.user_id == user_id))).scalars().all()
    voice_rows = (await db.execute(select(VoiceNoteRow).where(VoiceNoteRow.user_id == user_id))).scalars().all()
    transcripts_by_entry: dict[str, list[str]] = {}
    for v in voice_rows:
        if v.transcript.strip():
            transcripts_by_entry.setdefault(v.entry_id, []).append(_safe_clip(v.transcript, 180))

    entries_dicts = [entry_to_dict(r) for r in entries_rows]
    decisions_dicts = [decision_to_dict(r) for r in decisions_rows]
    patterns = derive_patterns(entries_dicts, decisions_dicts)[:3]

    # Rolling 7-day journal summary (dreams and sample entries excluded from AI context)
    recent_entries = [
        r for r in entries_rows
        if r.created_at >= seven_days and not r.sample and "dream" not in (r.tags or []) and r.kind != "screen_time"
    ]
    mood_counts = dict(Counter(r.feeling.strip() for r in recent_entries if r.feeling.strip()))
    journal_snippets = [
        {
            "dayKey": r.day_key,
            "kind": r.kind,
            "mood": r.feeling.strip() or None,
            "planned": r.planned,
            "text": _safe_clip(
                " ".join(x for x in [r.situation, r.action, r.thought, r.consequence] if x.strip()),
                220,
            ),
            "voiceTranscripts": transcripts_by_entry.get(r.id, []),
        }
        for r in recent_entries[:6]
    ]

    # Semantic pgvector recall across ALL eligible past journal entries when asking a question.
    related_snippets: list[dict[str, Any]] = []
    if query and query.strip():
        q_vec = await embed_text(query, role="query")
        if q_vec is not None:
            recent_ids = {r.id for r in recent_entries[:6]}
            candidates = (
                await db.execute(
                    select(EntryRow)
                    .where(
                        EntryRow.user_id == user_id,
                        EntryRow.deleted.is_(False),
                        EntryRow.sample.is_(False),
                        EntryRow.embedding.is_not(None),
                    )
                    .order_by(EntryRow.created_at.desc())
                    .limit(120)
                )
            ).scalars().all()
            scored: list[tuple[float, EntryRow]] = []
            for row in candidates:
                if row.id in recent_ids or row.kind == "screen_time" or "dream" in (row.tags or []):
                    continue
                if row.embedding is None:
                    continue
                sim = cosine_similarity(q_vec, list(row.embedding))
                if sim > 0.35:
                    scored.append((sim, row))
            scored.sort(key=lambda x: -x[0])
            related_snippets = [
                {
                    "dayKey": r.day_key,
                    "kind": r.kind,
                    "mood": r.feeling.strip() or None,
                    "similarity": round(sim, 3),
                    "text": _safe_clip(
                        " ".join(x for x in [r.situation, r.action, r.thought, r.consequence] if x.strip()),
                        220,
                    ),
                    "voiceTranscripts": transcripts_by_entry.get(r.id, []),
                }
                for sim, r in scored[:4]
            ]

    # Rolling 14-day practice / sit history
    sessions_rows = (
        await db.execute(
            select(SessionRow)
            .where(SessionRow.user_id == user_id, SessionRow.ended_at >= fourteen_days)
            .order_by(SessionRow.ended_at.desc())
            .limit(40)
        )
    ).scalars().all()
    finished = [s for s in sessions_rows if s.status in ("completed", "stopped_early")]
    stop_reasons = dict(Counter(s.stop_reason for s in finished if s.stop_reason))
    practice_counts = dict(Counter((s.technique or s.practice_id) for s in finished).most_common(4))
    total_minutes = round(sum(s.actual_sec for s in finished) / 60)
    recent_sits = [
        {
            "practiceId": s.practice_id,
            "technique": s.technique,
            "minutes": max(1, round(s.actual_sec / 60)),
            "before": s.feeling_before or None,
            "after": s.feeling_after or None,
            "note": _safe_clip(s.note, 140) if s.note.strip() else None,
        }
        for s in finished[:6]
    ]

    # 7-day awareness cue response rates
    cues_rows = (
        await db.execute(
            select(CueEventRow).where(CueEventRow.user_id == user_id, CueEventRow.planned_at >= seven_days, CueEventRow.planned_at <= now)
        )
    ).scalars().all()
    cue_answers = Counter(c.answer or "ignored" for c in cues_rows)

    # Active experiment
    exp_rows = (
        await db.execute(select(ExperimentRow).where(ExperimentRow.user_id == user_id).order_by(ExperimentRow.created_at.desc()).limit(5))
    ).scalars().all()
    active_exp = next((r.data for r in exp_rows if r.data.get("status") in ("running", "paused")), None)

    # Approved/extracted durable memory facts
    fact_rows = (
        await db.execute(
            select(MemoryFactRow).where(MemoryFactRow.user_id == user_id).order_by(MemoryFactRow.created_at.desc()).limit(20)
        )
    ).scalars().all()

    # Recent multi-turn conversation history
    msg_rows = (
        await db.execute(
            select(MessageRow).where(MessageRow.user_id == user_id).order_by(MessageRow.created_at.desc()).limit(8)
        )
    ).scalars().all()
    history = [
        {"role": "user" if m.role == "user" else "assistant", "text": _safe_clip(m.content, 400)}
        for m in reversed(msg_rows)
    ]

    answers = profile.get("answers") or {}
    summarized_answers = {
        k: {"picks": v.get("picks", []), "text": _safe_clip(str(v.get("text", "")), 200)}
        for k, v in answers.items()
        if isinstance(v, dict) and v.get("status") == "answered"
    }

    return {
        "profile": {
            "language": profile.get("language") or "en",
            "helpStyle": profile.get("helpStyle") or "gentle",
            "guideLength": profile.get("guideLength") or "medium",
            "focusText": _safe_clip(str(profile.get("focusText") or ""), 240),
            "openQuestion": _safe_clip(str(profile.get("openQuestion") or ""), 240),
            "sitOn": bool(profile.get("sitOn", True)),
            "sitPracticeId": profile.get("sitPracticeId"),
            "sitDurationSec": profile.get("sitDurationSec"),
            "planRemoved": profile.get("planRemoved") or [],
            "answers": summarized_answers,
        },
        "journal": {
            "count7d": len(recent_entries),
            "moodCounts": mood_counts,
            "recent": journal_snippets,
            "related": related_snippets,
        },
        "practices": {
            "count14d": len(finished),
            "totalMinutes14d": total_minutes,
            "topPractices": practice_counts,
            "stopReasons": stop_reasons,
            "recent": recent_sits,
        },
        "reminders": {
            "enabled": bool(reminders.get("enabled", True)) and not bool(reminders.get("pauseAll", False)),
            "timing": reminders.get("timing", "varied"),
            "frequency": reminders.get("frequency", "normal"),
            "perDay": reminders.get("perDay", 4),
            "window": reminders.get("window"),
            "quiet": reminders.get("quiet"),
            "last7d": {
                "noticed": cue_answers.get("noticed", 0),
                "later": cue_answers.get("later", 0),
                "opened": cue_answers.get("opened", 0),
                "ignored": cue_answers.get("ignored", 0),
            },
            "journalReminders": journal_rem,
            "meditationReminders": meditation_rem,
        },
        "patterns": [
            {
                "key": p["key"],
                "sentence": p["sentence"],
                "matchCount": p["matchCount"],
                "contextCount": p["contextCount"],
                "exceptionCount": len(p["exceptionEntryIds"]),
            }
            for p in patterns
        ],
        "experiment": active_exp,
        "facts": [{"id": f.id, "text": f.text, "source": f.source} for f in fact_rows],
        "history": history,
    }


def context_strings_for_safety(context: dict[str, Any]) -> list[str]:
    """Flatten every user-derived string in context so needs_care() checks all of it."""
    out: list[str] = []
    prof = context.get("profile") or {}
    out.extend([str(prof.get("focusText") or ""), str(prof.get("openQuestion") or "")])
    for v in (prof.get("answers") or {}).values():
        if isinstance(v, dict) and v.get("text"):
            out.append(str(v["text"]))
    for entry in (context.get("journal") or {}).get("recent") or []:
        out.append(str(entry.get("text") or ""))
        out.extend(entry.get("voiceTranscripts") or [])
    for entry in (context.get("journal") or {}).get("related") or []:
        out.append(str(entry.get("text") or ""))
        out.extend(entry.get("voiceTranscripts") or [])
    for fact in context.get("facts") or []:
        out.append(str(fact.get("text") or ""))
    for msg in context.get("history") or []:
        if msg.get("role") == "user":
            out.append(str(msg.get("text") or ""))
    return [x for x in out if x.strip()]


async def pattern_entry_ids_for(db: AsyncSession, user_id: str, source_ids: list[str]) -> list[str]:
    """Return deduplicated entry IDs backing any cited pattern keys so deletions clear replies."""
    keys = {s for s in source_ids if "->" in s}
    if not keys:
        return []
    entries_rows = (
        await db.execute(
            select(EntryRow)
            .where(EntryRow.user_id == user_id, EntryRow.deleted.is_(False))
            .order_by(EntryRow.created_at.desc())
            .limit(80)
        )
    ).scalars().all()
    decisions_rows = (await db.execute(select(DecisionRow).where(DecisionRow.user_id == user_id))).scalars().all()
    patterns = derive_patterns([entry_to_dict(r) for r in entries_rows], [decision_to_dict(r) for r in decisions_rows])
    ids: list[str] = []
    for p in patterns:
        if p["key"] in keys:
            ids.extend(p.get("exampleEntryIds") or [])
            ids.extend(p.get("exceptionEntryIds") or [])
    return list(dict.fromkeys(ids))
