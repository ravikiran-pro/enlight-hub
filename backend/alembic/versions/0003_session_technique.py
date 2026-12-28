"""Add custom session.technique and reminders.meditation_reminders.

Revision ID: 0003_session_technique
Revises: 0002_vector_1024_bge_m3
Create Date: 2026-12-28

Targets ONLY the configured RETURN_DB_SCHEMA (return_app). Never touches `public` or `catalog`.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy import text

from alembic import op
from app.config import get_settings

revision: str = "0003_session_technique"
down_revision: str | None = "0002_vector_1024_bge_m3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        schema = get_settings().safe_schema
        bind.execute(text(f'SET LOCAL search_path TO "{schema}", public'))
        bind.execute(text(f'ALTER TABLE "{schema}".sessions ADD COLUMN IF NOT EXISTS technique VARCHAR(80)'))
        bind.execute(
            text(
                f'ALTER TABLE "{schema}".reminders ADD COLUMN IF NOT EXISTS '
                f"meditation_reminders JSON NOT NULL DEFAULT '{{\"enabled\": false, \"times\": [420]}}'::json"
            )
        )
    else:
        insp = sa.inspect(bind)
        sess_cols = {c["name"] for c in insp.get_columns("sessions")}
        if "technique" not in sess_cols:
            with op.batch_alter_table("sessions") as batch:
                batch.add_column(sa.Column("technique", sa.String(80), nullable=True))
        rem_cols = {c["name"] for c in insp.get_columns("reminders")}
        if "meditation_reminders" not in rem_cols:
            with op.batch_alter_table("reminders") as batch:
                batch.add_column(sa.Column("meditation_reminders", sa.JSON(), nullable=False, server_default='{"enabled": false, "times": [420]}'))


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        schema = get_settings().safe_schema
        bind.execute(text(f'ALTER TABLE "{schema}".sessions DROP COLUMN IF EXISTS technique'))
        bind.execute(text(f'ALTER TABLE "{schema}".reminders DROP COLUMN IF EXISTS meditation_reminders'))
    else:
        with op.batch_alter_table("sessions") as batch:
            batch.drop_column("technique")
        with op.batch_alter_table("reminders") as batch:
            batch.drop_column("meditation_reminders")
