"""Switch pgvector embedding columns from 384 to 1024 dims for @cf/baai/bge-m3.

Revision ID: 0002_vector_1024_bge_m3
Revises: 0001_initial_return_schema
Create Date: 2026-12-28

Targets ONLY the configured RETURN_DB_SCHEMA (return_app). Never touches `public` or `catalog`.
"""

from collections.abc import Sequence

from sqlalchemy import text

from alembic import op
from app.config import get_settings

revision: str = "0002_vector_1024_bge_m3"
down_revision: str | None = "0001_initial_return_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    schema = get_settings().safe_schema
    bind.execute(text(f'SET LOCAL search_path TO "{schema}", public'))
    for table in ("lessons", "entries"):
        bind.execute(
            text(
                f'ALTER TABLE "{schema}"."{table}" '
                f'ALTER COLUMN embedding TYPE "{schema}".vector(1024) USING NULL'
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    schema = get_settings().safe_schema
    bind.execute(text(f'SET LOCAL search_path TO "{schema}", public'))
    for table in ("lessons", "entries"):
        bind.execute(
            text(
                f'ALTER TABLE "{schema}"."{table}" '
                f'ALTER COLUMN embedding TYPE "{schema}".vector(384) USING NULL'
            )
        )
