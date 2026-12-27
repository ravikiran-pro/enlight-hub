import hashlib
import secrets

from fastapi import Depends, Header, HTTPException
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import User
from app.db.session import get_db

_pwd = PasswordHash.recommended()


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_password(password: str) -> str:
    return _pwd.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _pwd.verify(password, password_hash)
    except Exception:
        return False


def extract_bearer(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        return ""
    token = authorization[7:].strip()
    return token if len(token) >= 20 else ""


async def get_current_user(
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> User:
    token = extract_bearer(authorization)
    if not token:
        raise HTTPException(status_code=401, detail={"error": "unauthorized"})
    user = (await db.execute(select(User).where(User.token_hash == hash_token(token)))).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=401, detail={"error": "unknown"})
    return user
