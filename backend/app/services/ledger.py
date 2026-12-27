import time
from collections import defaultdict, deque
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.models import DailyQuotaRow, SpendLedgerRow

_minute_windows: dict[str, deque[float]] = defaultdict(deque)


def _utc_day() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


def _utc_month() -> str:
    return datetime.now(UTC).strftime("%Y-%m")


async def check_and_increment_rate_limit(db: AsyncSession, user_id: str, count_daily: bool = True) -> str | None:
    """Returns None if allowed, or error code ('slow' | 'day') if limited."""
    settings = get_settings()
    now = time.monotonic()
    q = _minute_windows[user_id]
    while q and now - q[0] >= 60.0:
        q.popleft()
    if len(q) >= settings.return_per_minute:
        return "slow"
    q.append(now)

    if not count_daily:
        return None
    day = _utc_day()
    row = (
        await db.execute(select(DailyQuotaRow).where(DailyQuotaRow.user_id == user_id, DailyQuotaRow.day == day))
    ).scalar_one_or_none()
    if row is None:
        row = DailyQuotaRow(user_id=user_id, day=day, count=0)
        db.add(row)
    if row.count >= settings.return_per_day:
        return "day"
    row.count += 1
    await db.commit()
    return None


async def reserve_budget(db: AsyncSession, estimated_usd: float) -> float | None:
    """Reserve estimated USD for the month. Returns reserved amount, or None if cap exceeded."""
    settings = get_settings()
    month = _utc_month()
    row = (await db.execute(select(SpendLedgerRow).where(SpendLedgerRow.month == month))).scalar_one_or_none()
    if row is None:
        row = SpendLedgerRow(month=month, usd_spent=0.0, requests=0)
        db.add(row)
        await db.flush()
    if row.usd_spent + estimated_usd > settings.return_monthly_usd:
        return None
    row.usd_spent += estimated_usd
    row.requests += 1
    await db.commit()
    return estimated_usd


async def settle_budget(db: AsyncSession, reserved_usd: float, actual_usd: float | None) -> None:
    """Fail-closed settlement: if actual_usd is None (missing usage), KEEP reserved amount."""
    if actual_usd is None:
        return
    month = _utc_month()
    row = (await db.execute(select(SpendLedgerRow).where(SpendLedgerRow.month == month))).scalar_one_or_none()
    if row is None:
        return
    delta = actual_usd - reserved_usd
    row.usd_spent = max(0.0, row.usd_spent + delta)
    await db.commit()
