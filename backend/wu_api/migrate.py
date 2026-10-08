"""
Применение миграций из backend/migrations по порядку.
Каждая миграция — в своей транзакции; одновременный запуск защищён advisory-lock'ом.

Запуск:  DATABASE_URL=postgres://... python -m wu_api.migrate
"""
import asyncio
import logging
import os
import sys
from pathlib import Path

import asyncpg

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"
log = logging.getLogger("wu_api.migrate")


async def run_migrations(dsn: str) -> list[str]:
    conn = await asyncpg.connect(dsn)
    applied_now: list[str] = []
    try:
        await conn.execute("select pg_advisory_lock(7700)")
        await conn.execute(
            "create table if not exists public.schema_migrations ("
            " version text primary key, applied_at timestamptz not null default now())"
        )
        done = {r["version"] for r in await conn.fetch("select version from public.schema_migrations")}
        for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            if path.name in done:
                continue
            log.info("applying migration %s", path.name)
            async with conn.transaction():
                await conn.execute(path.read_text(encoding="utf-8"))
                await conn.execute("insert into public.schema_migrations (version) values ($1)", path.name)
            applied_now.append(path.name)
        return applied_now
    finally:
        await conn.execute("select pg_advisory_unlock(7700)")
        await conn.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
    dsn = os.getenv("DATABASE_URL")
    if not dsn:
        sys.exit("DATABASE_URL не задан")
    applied = asyncio.run(run_migrations(dsn))
    print("applied:", applied or "nothing new")
