import asyncio
from logging.config import fileConfig

from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context
from app.config import get_settings
from app.db.models import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _sync_url_and_schema() -> tuple[str, str]:
    settings = get_settings()
    return settings.normalized_database_url, settings.safe_schema


def run_migrations_offline() -> None:
    url, schema = _sync_url_and_schema()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        version_table_schema=schema if url.startswith("postgresql") else None,
        include_schemas=False,
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    settings = get_settings()
    is_pg = connection.dialect.name == "postgresql"
    schema = settings.safe_schema if is_pg else None

    if is_pg and schema:
        connection.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
        connection.execute(text(f'SET LOCAL search_path TO "{schema}", public'))
        try:
            with connection.begin_nested():
                connection.execute(text(f'CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA "{schema}"'))
        except Exception:
            connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        connection = connection.execution_options(schema_translate_map={None: schema})

    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        version_table_schema=schema,
        include_schemas=False,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    url, schema = _sync_url_and_schema()
    cfg = config.get_section(config.config_ini_section, {})
    cfg["sqlalchemy.url"] = url
    connect_args = {"server_settings": {"search_path": f"{schema},public"}} if url.startswith("postgresql") else {}
    connectable = async_engine_from_config(
        cfg,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
        await connection.commit()
    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
