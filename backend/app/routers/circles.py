import hashlib
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import CircleMemberRow, CircleReportRow, CircleRow, CircleShareRow, User, now_ms
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.ledger import check_and_increment_rate_limit

router = APIRouter(prefix="/api/circles", tags=["circles"])

MAX_MEMBERS = 12
MAX_CIRCLES_PER_USER = 3
ENOUGH_PEOPLE = 3
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _code() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(10))


def _clean_text(raw: str, limit: int) -> str:
    s = re.sub(r"https?://\S+|\S+@\S+|\d{3}[-\s]?\d{3}[-\s]?\d{4}|\d{6,}", "", raw or "")
    return " ".join(s.split())[:limit]


def _member_id(circle_id: str, user_id: str) -> str:
    return hashlib.sha256(f"{circle_id}:{user_id}".encode()).hexdigest()[:16]


def _day_key(offset_days: int = 0) -> str:
    return (datetime.now(UTC) - timedelta(days=offset_days)).strftime("%Y-%m-%d")


async def _circle_views(db: AsyncSession, user: User) -> list[dict[str, Any]]:
    memberships = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.user_id == user.id))).scalars().all()
    if not memberships:
        return []
    week_days = {_day_key(i) for i in range(7)}
    month_days = {_day_key(i) for i in range(30)}
    out: list[dict[str, Any]] = []
    for me in memberships:
        circle = (await db.execute(select(CircleRow).where(CircleRow.id == me.circle_id))).scalar_one_or_none()
        if not circle:
            continue
        members = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.circle_id == circle.id))).scalars().all()
        shares = (await db.execute(select(CircleShareRow).where(CircleShareRow.circle_id == circle.id))).scalars().all()
        blocked = set(me.blocked_ids or [])

        week_users = {s.user_id for s in shares if s.day_key in week_days and s.count > 0}
        month_users = {s.user_id for s in shares if s.day_key in month_days and s.count > 0}
        week_total = sum(s.count for s in shares if s.day_key in week_days)
        month_total = sum(s.count for s in shares if s.day_key in month_days)

        out.append({
            "id": circle.id,
            "name": circle.name,
            "code": circle.code if circle.owner_user_id == user.id else None,
            "isOwner": circle.owner_user_id == user.id,
            "memberId": me.member_id,
            "members": [
                {"id": m.member_id, "alias": m.alias, "phrase": m.phrase, "isMe": m.user_id == user.id}
                for m in members
                if m.member_id not in blocked
            ],
            "week": {"people": len(week_users), "total": week_total if len(week_users) >= ENOUGH_PEOPLE else None},
            "month": {"people": len(month_users), "total": month_total if len(month_users) >= ENOUGH_PEOPLE else None},
        })
    return out


@router.get("")
async def list_circles(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return {"circles": await _circle_views(db, user)}


class CreateCircle(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    alias: str = Field(min_length=1, max_length=32)


@router.post("")
async def create_circle(body: CreateCircle, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    limited = await check_and_increment_rate_limit(db, user.id, count_daily=False)
    if limited:
        raise HTTPException(status_code=429, detail={"error": limited})
    existing = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.user_id == user.id))).scalars().all()
    if len(existing) >= MAX_CIRCLES_PER_USER:
        raise HTTPException(status_code=400, detail={"error": "limit"})
    cid = f"ci-{uuid.uuid4().hex[:10]}"
    db.add(CircleRow(id=cid, name=_clean_text(body.name, 60) or "Circle", code=_code(), owner_user_id=user.id, created_at=now_ms()))
    db.add(CircleMemberRow(circle_id=cid, user_id=user.id, member_id=_member_id(cid, user.id), alias=_clean_text(body.alias, 32) or "Member", phrase="", blocked_ids=[], joined_at=now_ms()))
    await db.commit()
    return {"circles": await _circle_views(db, user)}


class JoinCircle(BaseModel):
    code: str = Field(min_length=4, max_length=32)
    alias: str = Field(min_length=1, max_length=32)


@router.post("/join")
async def join_circle(body: JoinCircle, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    limited = await check_and_increment_rate_limit(db, user.id, count_daily=False)
    if limited:
        raise HTTPException(status_code=429, detail={"error": limited})
    code = body.code.strip().upper()
    circle = (await db.execute(select(CircleRow).where(CircleRow.code == code))).scalar_one_or_none()
    if not circle:
        raise HTTPException(status_code=404, detail={"error": "code"})
    members = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.circle_id == circle.id))).scalars().all()
    if any(m.user_id == user.id for m in members):
        return {"circles": await _circle_views(db, user)}
    if len(members) >= MAX_MEMBERS:
        raise HTTPException(status_code=400, detail={"error": "full"})
    mine = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.user_id == user.id))).scalars().all()
    if len(mine) >= MAX_CIRCLES_PER_USER:
        raise HTTPException(status_code=400, detail={"error": "limit"})
    db.add(CircleMemberRow(circle_id=circle.id, user_id=user.id, member_id=_member_id(circle.id, user.id), alias=_clean_text(body.alias, 32) or "Member", phrase="", blocked_ids=[], joined_at=now_ms()))
    await db.commit()
    return {"circles": await _circle_views(db, user)}


class ShareInput(BaseModel):
    count: int = Field(ge=1, le=200)
    phrase: str | None = Field(default=None, max_length=80)


@router.post("/{circle_id}/share")
async def share(circle_id: str, body: ShareInput, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    me = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.circle_id == circle_id, CircleMemberRow.user_id == user.id))).scalar_one_or_none()
    if not me:
        raise HTTPException(status_code=404, detail={"error": "not_member"})
    if body.phrase is not None:
        me.phrase = _clean_text(body.phrase, 80)
    day = _day_key(0)
    row = (await db.execute(select(CircleShareRow).where(CircleShareRow.circle_id == circle_id, CircleShareRow.user_id == user.id, CircleShareRow.day_key == day))).scalar_one_or_none()
    if row is None:
        db.add(CircleShareRow(circle_id=circle_id, user_id=user.id, day_key=day, count=body.count, created_at=now_ms()))
    else:
        row.count = body.count
    await db.commit()
    return {"circles": await _circle_views(db, user)}


class MemberAction(BaseModel):
    memberId: str = Field(min_length=1, max_length=64)


@router.post("/{circle_id}/block")
async def block(circle_id: str, body: MemberAction, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    me = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.circle_id == circle_id, CircleMemberRow.user_id == user.id))).scalar_one_or_none()
    target = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.circle_id == circle_id, CircleMemberRow.member_id == body.memberId))).scalar_one_or_none()
    if not me or not target:
        raise HTTPException(status_code=404, detail={"error": "not_found"})
    me.blocked_ids = list({*(me.blocked_ids or []), target.member_id})
    await db.commit()
    return {"circles": await _circle_views(db, user)}


@router.post("/{circle_id}/report")
async def report(circle_id: str, body: MemberAction, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    limited = await check_and_increment_rate_limit(db, user.id, count_daily=False)
    if limited:
        raise HTTPException(status_code=429, detail={"error": limited})
    target = (await db.execute(select(CircleMemberRow).where(CircleMemberRow.circle_id == circle_id, CircleMemberRow.member_id == body.memberId))).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=404, detail={"error": "not_found"})
    db.add(CircleReportRow(circle_id=circle_id, reporter_user_id=user.id, target_member_id=target.member_id, alias=target.alias, day=_day_key(0), created_at=now_ms()))
    await db.commit()
    return {"circles": await _circle_views(db, user)}


@router.post("/{circle_id}/leave")
async def leave(circle_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    await db.execute(delete(CircleMemberRow).where(CircleMemberRow.circle_id == circle_id, CircleMemberRow.user_id == user.id))
    await db.execute(delete(CircleShareRow).where(CircleShareRow.circle_id == circle_id, CircleShareRow.user_id == user.id))
    await db.commit()
    return {"circles": await _circle_views(db, user)}
