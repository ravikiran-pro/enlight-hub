"""Initial Return isolated schema (return_app).

Revision ID: 0001_initial_return_schema
Revises:
Create Date: 2026-12-28

Targets ONLY the configured RETURN_DB_SCHEMA (default: return_app) via
`schema_translate_map={None: schema}`. Never touches `public` or `catalog`.
"""

from collections.abc import Sequence

from sqlalchemy import text

from alembic import op
from app.config import get_settings
from app.db.models import Base

revision: str = "0001_initial_return_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        schema = get_settings().safe_schema
        bind.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
        bind.execute(text(f'SET LOCAL search_path TO "{schema}", public'))
        try:
            with bind.begin_nested():
                bind.execute(text(f'CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA "{schema}"'))
        except Exception:
            bind.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        scoped = bind.execution_options(schema_translate_map={None: schema})
        Base.metadata.create_all(bind=scoped)
    else:
        Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        schema = get_settings().safe_schema
        scoped = bind.execution_options(schema_translate_map={None: schema})
        Base.metadata.drop_all(bind=scoped)
    else:
        Base.metadata.drop_all(bind=bind)
