import time
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import TypeDecorator


class EmbeddingVector(TypeDecorator[list[float] | None]):
    """Uses native pgvector(1024) on PostgreSQL (bge-m3 EN + TA) and JSON array on SQLite tests."""

    impl = JSON(none_as_null=True)
    cache_ok = True

    def load_dialect_impl(self, dialect: Any) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(Vector(1024))
        return dialect.type_descriptor(JSON(none_as_null=True))

    def process_bind_param(self, value: list[float] | None, dialect: Any) -> Any:
        return value

    def process_result_value(self, value: Any, dialect: Any) -> list[float] | None:
        if value is None:
            return None
        return [float(x) for x in value]


def now_ms() -> int:
    return int(time.time() * 1000)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    identifier: Mapped[str | None] = mapped_column(String(160), unique=True, index=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Kept nullable for future OTP verification.
    verified_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class ProfileRow(Base):
    __tablename__ = "profiles"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    updated_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class RemindersRow(Base):
    __tablename__ = "reminders"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    journal_reminders: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    meditation_reminders: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    updated_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class LessonRow(Base):
    """Return's original lessons and separate draft teacher paraphrases."""

    __tablename__ = "lessons"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    attribution: Mapped[str] = mapped_column(String(128), nullable=False)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    rights: Mapped[str | None] = mapped_column(Text, nullable=True)
    contrary_view: Mapped[str | None] = mapped_column(Text, nullable=True)
    limits: Mapped[str | None] = mapped_column(Text, nullable=True)
    topics: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    practice_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    compared_on: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # NULL keeps named-teacher drafts hidden from users and the AI Guide.
    approved_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    approved_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingVector(), nullable=True)


class EntryRow(Base):
    __tablename__ = "entries"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, index=True, nullable=False)
    day_key: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    situation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    feeling: Mapped[str] = mapped_column(Text, default="", nullable=False)
    thought: Mapped[str] = mapped_column(Text, default="", nullable=False)
    action: Mapped[str] = mapped_column(Text, default="", nullable=False)
    consequence: Mapped[str] = mapped_column(Text, default="", nullable=False)
    intention: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    source: Mapped[str] = mapped_column(String(16), default="user", nullable=False)
    practice_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    usefulness: Mapped[int | None] = mapped_column(Integer, nullable=True)
    difficulty: Mapped[int | None] = mapped_column(Integer, nullable=True)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sample: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    planned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    next_step: Mapped[str | None] = mapped_column(String(32), nullable=True)
    next_place: Mapped[str] = mapped_column(Text, default="", nullable=False)
    noticed_when: Mapped[str | None] = mapped_column(String(32), nullable=True)
    prompted: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    muted_tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    body_marks: Mapped[dict[str, str]] = mapped_column(JSON, default=dict, nullable=False)
    part_order: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    edited_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingVector(), nullable=True)


class VoiceNoteRow(Base):
    __tablename__ = "voice_notes"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    entry_id: Mapped[str] = mapped_column(ForeignKey("entries.id", ondelete="CASCADE"), index=True, nullable=False)
    file: Mapped[str] = mapped_column(String(255), nullable=False)
    seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    transcript: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class SessionRow(Base):
    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    practice_id: Mapped[str] = mapped_column(String(128), nullable=False)
    started_at: Mapped[int] = mapped_column(BigInteger, nullable=False)
    ended_at: Mapped[int] = mapped_column(BigInteger, index=True, nullable=False)
    planned_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    actual_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    star: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    urge_before: Mapped[int | None] = mapped_column(Integer, nullable=True)
    urge_after: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stop_reason: Mapped[str | None] = mapped_column(String(32), nullable=True)
    taps: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    labels: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    carried: Mapped[str | None] = mapped_column(String(32), nullable=True)
    approach: Mapped[str | None] = mapped_column(String(32), nullable=True)
    strain: Mapped[int | None] = mapped_column(Integer, nullable=True)
    feeling_before: Mapped[str] = mapped_column(Text, default="", nullable=False)
    feeling_after: Mapped[str] = mapped_column(Text, default="", nullable=False)
    technique: Mapped[str | None] = mapped_column(String(80), nullable=True)
    in_map: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CueEventRow(Base):
    __tablename__ = "cue_events"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    planned_at: Mapped[int] = mapped_column(BigInteger, index=True, nullable=False)
    day_key: Mapped[str] = mapped_column(String(16), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    practice_id: Mapped[str] = mapped_column(String(128), nullable=False)
    answer: Mapped[str | None] = mapped_column(String(32), nullable=True)
    answered_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class DayCheckRow(Base):
    __tablename__ = "day_checks"
    __table_args__ = (UniqueConstraint("user_id", "day_key", name="uq_day_checks_user_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    day_key: Mapped[str] = mapped_column(String(16), nullable=False)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class ExperimentRow(Base):
    __tablename__ = "experiments"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class DecisionRow(Base):
    __tablename__ = "decisions"
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_decisions_user_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    key: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    wording: Mapped[str] = mapped_column(Text, default="", nullable=False)
    exception_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    first_moment: Mapped[str | None] = mapped_column(String(32), nullable=True)
    updated_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class ReviewViewRow(Base):
    __tablename__ = "review_views"
    __table_args__ = (UniqueConstraint("user_id", "week_key", name="uq_reviews_user_week"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    week_key: Mapped[str] = mapped_column(String(32), nullable=False)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class RevisitRow(Base):
    __tablename__ = "revisits"
    __table_args__ = (UniqueConstraint("user_id", "target_id", name="uq_revisits_user_target"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    target_id: Mapped[str] = mapped_column(String(128), nullable=False)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class RoutineRow(Base):
    __tablename__ = "routines"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    steps: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class UsageRow(Base):
    __tablename__ = "device_usage"
    __table_args__ = (UniqueConstraint("user_id", "day_key", "app", name="uq_usage_user_day_app"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    day_key: Mapped[str] = mapped_column(String(16), nullable=False)
    app: Mapped[str] = mapped_column(String(255), nullable=False)
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    opens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class RetreatRow(Base):
    __tablename__ = "retreats"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    updated_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class MessageRow(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # 'user' | 'companion'
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, index=True, nullable=False)
    source_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    entry_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    suggested_action: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)


class MemoryFactRow(Base):
    __tablename__ = "memory_facts"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    text: Mapped[str] = mapped_column(String(300), nullable=False)
    source: Mapped[str] = mapped_column(String(16), default="user", nullable=False)  # 'user' | 'ai'
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class SpendLedgerRow(Base):
    __tablename__ = "spend_ledger"

    month: Mapped[str] = mapped_column(String(7), primary_key=True)  # YYYY-MM
    usd_spent: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    requests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class DailyQuotaRow(Base):
    __tablename__ = "daily_quota"
    __table_args__ = (UniqueConstraint("user_id", "day", name="uq_quota_user_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    day: Mapped[str] = mapped_column(String(10), nullable=False)
    count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class CircleRow(Base):
    __tablename__ = "circles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    owner_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class CircleMemberRow(Base):
    __tablename__ = "circle_members"
    __table_args__ = (UniqueConstraint("circle_id", "user_id", name="uq_circle_member"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    circle_id: Mapped[str] = mapped_column(ForeignKey("circles.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    member_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    alias: Mapped[str] = mapped_column(String(40), nullable=False)
    phrase: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    blocked_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    joined_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class CircleShareRow(Base):
    __tablename__ = "circle_shares"
    __table_args__ = (UniqueConstraint("circle_id", "user_id", "day_key", name="uq_circle_share"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    circle_id: Mapped[str] = mapped_column(ForeignKey("circles.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    day_key: Mapped[str] = mapped_column(String(16), nullable=False)
    count: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)


class CircleReportRow(Base):
    __tablename__ = "circle_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    circle_id: Mapped[str] = mapped_column(ForeignKey("circles.id", ondelete="CASCADE"), index=True, nullable=False)
    reporter_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    target_member_id: Mapped[str] = mapped_column(String(64), nullable=False)
    alias: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    day: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, nullable=False)
