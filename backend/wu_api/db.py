"""Пул соединений Postgres и перевод ошибок ядра в HTTP-ответы."""
import json
import logging
from decimal import Decimal

import asyncpg

log = logging.getLogger("wu_api.db")


def _decode_json(value: str):
    # Деньги не теряют точность: все числа из jsonb → Decimal
    return json.loads(value, parse_float=Decimal, parse_int=Decimal)


async def _init_connection(conn: asyncpg.Connection) -> None:
    for t in ("json", "jsonb"):
        await conn.set_type_codec(t, encoder=lambda v: json.dumps(v, default=str), decoder=_decode_json, schema="pg_catalog")


async def create_pool(dsn: str) -> asyncpg.Pool:
    return await asyncpg.create_pool(dsn, min_size=1, max_size=10, init=_init_connection, command_timeout=60)


class CoreError(Exception):
    """Бизнес-ошибка ядра (SQLSTATE WU4xx) — показывается пользователю."""

    STATUS = {"WU400": 400, "WU402": 409, "WU403": 403, "WU404": 404, "WU409": 409}

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message

    @property
    def http_status(self) -> int:
        return self.STATUS.get(self.code, 400)


def translate(e: Exception) -> Exception:
    """asyncpg-ошибка → CoreError (для WU4xx) или исходная (внутренняя ошибка, 500)."""
    code = getattr(e, "sqlstate", None)
    if isinstance(code, str) and code.startswith("WU4"):
        return CoreError(code, getattr(e, "message", None) or str(e))
    if code and code.startswith("WU9"):
        log.error("ledger integrity violation %s: %s", code, e)
    return e
