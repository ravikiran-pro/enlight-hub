import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ProfileRow, RemindersRow, User, now_ms
from app.db.session import get_db
from app.services.auth import get_current_user, hash_password, hash_token, new_token, verify_password
from app.services.serializers import (
    DEFAULT_JOURNAL_REMINDERS,
    DEFAULT_MEDITATION_REMINDERS,
    DEFAULT_PROFILE,
    DEFAULT_REMINDERS,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class Credentials(BaseModel):
    identifier: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=6, max_length=128)


class LoginCredentials(BaseModel):
    identifier: str = Field(min_length=1, max_length=160)
    password: str = Field(min_length=1, max_length=128)


def _clean_identifier(raw: str) -> str:
    return raw.strip().lower()


@router.post("/install")
async def install(db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    token = new_token()
    user = User(id=f"u-{uuid.uuid4().hex}", token_hash=hash_token(token), created_at=now_ms())
    db.add(user)
    await db.flush()
    db.add(ProfileRow(user_id=user.id, data=dict(DEFAULT_PROFILE), updated_at=now_ms()))
    db.add(
        RemindersRow(
            user_id=user.id,
            data=dict(DEFAULT_REMINDERS),
            journal_reminders=dict(DEFAULT_JOURNAL_REMINDERS),
            meditation_reminders=dict(DEFAULT_MEDITATION_REMINDERS),
            updated_at=now_ms(),
        )
    )
    await db.commit()
    return {"token": token, "userId": user.id}


@router.post("/register")
async def register(
    body: Credentials,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    """Attach a user-created login & password to the current anonymous profile (no OTP setup yet)."""
    ident = _clean_identifier(body.identifier)
    taken = (await db.execute(select(User).where(User.identifier == ident, User.id != user.id))).scalar_one_or_none()
    if taken is not None:
        raise HTTPException(status_code=409, detail={"error": "taken"})
    user.identifier = ident
    user.password_hash = hash_password(body.password)
    await db.commit()
    return {"ok": True, "identifier": ident, "verified": user.verified_at is not None}


@router.post("/login")
async def login(body: LoginCredentials, db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    """Sign in with a user-created identifier + password and issue a fresh device token."""
    ident = _clean_identifier(body.identifier)
    user = (await db.execute(select(User).where(User.identifier == ident))).scalar_one_or_none()
    if user is None or not user.password_hash or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail={"error": "credentials"})
    token = new_token()
    user.token_hash = hash_token(token)
    await db.commit()
    return {"token": token, "userId": user.id, "identifier": ident}


@router.get("/me")
async def me(user: User = Depends(get_current_user)) -> dict[str, object]:
    return {
        "userId": user.id,
        "identifier": user.identifier,
        "hasAccount": bool(user.identifier and user.password_hash),
        "verified": user.verified_at is not None,
    }


@router.delete("/install")
async def delete_account(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    """Wipes this user and every cascaded row from the backend database."""
    await db.execute(delete(User).where(User.id == user.id))
    await db.commit()
    return {"ok": True}
