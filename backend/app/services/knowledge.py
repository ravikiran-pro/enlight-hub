import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import LessonRow
from app.services.embeddings import cosine_similarity, embed_text, embed_texts
from app.services.patterns import derive_tags
from app.services.safety import load_kb_json

_STOP = {
    "the", "and", "but", "with", "that", "this", "what", "when", "have", "from", "about",
    "like", "just", "they", "them", "your", "you", "for", "are", "was", "not", "can", "how",
    "why", "does", "did", "its", "into", "out", "too", "there",
}


def stem(word: str) -> str:
    """Consistent stemmer that avoids mangling -ss / -us words like stillness or focus."""
    w = word.lower()
    if w.endswith(("ss", "us", "is")):
        return w
    for suffix in ("ing", "ed", "es", "s"):
        if len(w) > len(suffix) + 3 and w.endswith(suffix):
            return w[: -len(suffix)]
    return w


def tokens(text: str) -> set[str]:
    words = [w for w in re.split(r"[^a-z]+", text.lower()) if len(w) > 2 and w not in _STOP]
    return {stem(w) for w in words}


_KB_CACHE: dict[str, Any] | None = None


def get_kb() -> dict[str, Any]:
    global _KB_CACHE
    if _KB_CACHE is None:
        _KB_CACHE = load_kb_json()
    return _KB_CACHE


async def seed_lessons_if_empty(db: AsyncSession) -> None:
    """Seed Return's 14 lessons + 22 separate draft teacher paraphrases (approved_by = None)."""
    existing = set((await db.execute(select(LessonRow.id))).scalars().all())
    kb = get_kb()
    added = False
    for item in [*kb.get("lessons", []), *kb.get("teachings", [])]:
        if item["id"] in existing:
            continue
        review = item.get("review") or {}
        approved_by = review.get("approvedBy")
        if item.get("attribution") == "Return":
            approved_by = approved_by or "Return"
        db.add(
            LessonRow(
                id=item["id"],
                title=item["title"],
                body=item["body"],
                attribution=item["attribution"],
                source_url=item.get("sourceUrl"),
                source_note=item.get("sourceNote"),
                rights=item.get("rights"),
                contrary_view=item.get("contraryView"),
                limits=item.get("limits"),
                topics=item.get("topics") or [],
                practice_ids=item.get("practiceIds") or [],
                compared_on=review.get("comparedOn"),
                approved_by=approved_by,
                approved_at=None,
            )
        )
        added = True
    if added:
        await db.commit()


async def backfill_lesson_embeddings(db: AsyncSession) -> int:
    """Populate pgvector embeddings for any lessons missing them when HF_TOKEN is set."""
    rows = (await db.execute(select(LessonRow).where(LessonRow.embedding.is_(None)))).scalars().all()
    if not rows:
        return 0
    texts = [
        " ".join(x for x in [r.title, r.body, " ".join(r.topics or [])] if x.strip())
        for r in rows
    ]
    vectors = await embed_texts(texts, role="passage")
    updated = 0
    for row, vec in zip(rows, vectors, strict=False):
        if vec is not None:
            row.embedding = vec
            updated += 1
    if updated:
        await db.commit()
    return updated


async def retrieve_for_guide(
    db: AsyncSession,
    question: str,
    avoided_practices: set[str] | None = None,
    limit_lessons: int = 3,
    limit_practices: int = 4,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Retrieve approved lessons (hybrid pgvector + stemmed tags) and relevant practices."""
    avoid = avoided_practices or set()
    q_words = tokens(question) | {stem(t) for t in derive_tags(question)}
    q_vec = await embed_text(question, role="query")

    rows = (await db.execute(select(LessonRow))).scalars().all()
    # Teacher lessons stay hidden until approved_by is set.
    visible = [r for r in rows if r.attribution == "Return" or r.approved_by]

    scored_lessons: list[tuple[float, LessonRow]] = []
    for row in visible:
        score = 0.0
        row_topics = {stem(t) for t in (row.topics or [])}
        score += 2.0 * len(q_words & row_topics)
        score += 1.0 * len(q_words & tokens(row.title))
        score += 0.2 * len(q_words & tokens(row.body))
        if q_vec is not None and row.embedding is not None:
            sim = cosine_similarity(q_vec, list(row.embedding))
            if sim > 0.25:
                score += sim * 4.0
        if score > 0:
            scored_lessons.append((score, row))

    scored_lessons.sort(key=lambda x: -x[0])
    chosen_lessons = [
        {
            "id": r.id,
            "title": r.title,
            "body": r.body,
            "attribution": r.attribution,
            "contraryView": r.contrary_view,
            "sourceUrl": r.source_url,
            "practiceIds": r.practice_ids,
        }
        for _, r in scored_lessons[:limit_lessons]
    ]

    kb = get_kb()
    linked_ids = {pid for lesson in chosen_lessons for pid in lesson.get("practiceIds", [])}
    scored_practices: list[tuple[float, dict[str, Any]]] = []
    for p in kb.get("practices", []):
        if p["id"] in avoid:
            continue
        p_tags = {stem(t) for t in (p.get("situationTags") or [])}
        score = (3.0 if p["id"] in linked_ids else 0.0) + 2.0 * len(q_words & p_tags) + len(q_words & tokens(p["title"]))
        if score > 0:
            scored_practices.append((score, p))

    scored_practices.sort(key=lambda x: -x[0])
    chosen_practices = [
        {
            "id": p["id"],
            "title": p["title"],
            "invitation": p["invitation"],
            "durationSec": p.get("durationSec", 0),
        }
        for _, p in scored_practices[:limit_practices]
    ]
    return chosen_lessons, chosen_practices
