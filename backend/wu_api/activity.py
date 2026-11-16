"""Журнал действий пользователя (UI + API) для live-мониторинга админом."""
from __future__ import annotations

import json
import logging
import re
from typing import Any

import asyncpg

log = logging.getLogger("wu_api.activity")

_KIND = re.compile(r"^[a-z0-9_./:-]{1,64}$", re.I)
_LABEL_MAX = 240
_PATH_MAX = 200
_BATCH_MAX = 40

# Человекочитаемые подписи для типичных API-путей
_API_LABELS = {
    "POST /api/me/hello": "Вход / первый заход",
    "POST /api/me/onboarding/complete": "Онбординг завершён",
    "POST /api/paper/swap": "Конвертация / спот",
    "POST /api/paper/spot/orders": "Спот-ордер",
    "POST /api/paper/perp/positions": "Открытие фьючерса",
    "POST /api/paper/perp/orders": "Лимитный / условный ордер",
    "POST /api/paper/funds/add": "Пополнение paper",
    "POST /api/paper/funds/remove": "Списание paper",
    "POST /api/paper/reset": "Сброс paper",
    "POST /api/bot/session/start": "Бот: старт сессии",
    "POST /api/bot/session/finish": "Бот: финиш сессии",
    "POST /api/bot/session/abort": "Бот: отмена сессии",
    "POST /api/deposit": "Заявка на пополнение",
    "POST /api/deposit/claim": "Claim депозита",
    "POST /api/withdraw": "Заявка на вывод",
    "POST /api/gateway": "Шлюз пополнения",
    "POST /api/referral/attribute": "Реферальный код",
    "POST /api/me/whale-list": "WhaleList",
    "POST /api/auth/telegram": "Вход на сайте (Telegram)",
}


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    return t if len(t) <= n else t[: n - 1] + "…"


def _clean_payload(raw: Any) -> dict:
    if not isinstance(raw, dict):
        return {}
    out: dict[str, Any] = {}
    for i, (k, v) in enumerate(raw.items()):
        if i >= 24:
            break
        key = str(k)[:64]
        if isinstance(v, (str, int, float, bool)) or v is None:
            if isinstance(v, str) and len(v) > 500:
                out[key] = v[:499] + "…"
            else:
                out[key] = v
        elif isinstance(v, (list, dict)):
            try:
                s = json.dumps(v, ensure_ascii=False)
            except TypeError:
                continue
            out[key] = json.loads(s[:800]) if len(s) <= 800 else {"_truncated": True}
    return out


async def ensure_table(pool: asyncpg.Pool) -> None:
    async with pool.acquire() as c:
        await c.execute(
            """
            create table if not exists wu.activity_events (
              id bigserial primary key,
              telegram_id bigint not null,
              source text not null,
              kind text not null,
              label text not null default '',
              path text,
              payload jsonb not null default '{}'::jsonb,
              created_at timestamptz not null default now()
            )
            """
        )
        await c.execute(
            "create index if not exists activity_events_user_id_idx "
            "on wu.activity_events (telegram_id, id desc)"
        )


async def insert_event(
    pool: asyncpg.Pool,
    *,
    telegram_id: int,
    source: str,
    kind: str,
    label: str = "",
    path: str | None = None,
    payload: dict | None = None,
) -> None:
    if not pool or telegram_id <= 0:
        return
    if source not in ("ui", "api", "system"):
        return
    if not kind or not _KIND.match(kind):
        return
    try:
        async with pool.acquire() as c:
            await c.execute(
                "insert into wu.activity_events (telegram_id, source, kind, label, path, payload) "
                "values ($1, $2, $3, $4, $5, $6::jsonb)",
                telegram_id,
                source,
                kind[:64],
                _clip(label, _LABEL_MAX),
                _clip(path, _PATH_MAX) or None,
                json.dumps(_clean_payload(payload or {}), ensure_ascii=False),
            )
    except Exception:
        log.exception("activity insert failed telegram_id=%s kind=%s", telegram_id, kind)


async def insert_many(pool: asyncpg.Pool, telegram_id: int, events: list[dict]) -> int:
    if not pool or telegram_id <= 0 or not events:
        return 0
    n = 0
    for raw in events[:_BATCH_MAX]:
        if not isinstance(raw, dict):
            continue
        source = str(raw.get("source") or "ui")
        if source not in ("ui", "api", "system"):
            source = "ui"
        kind = str(raw.get("kind") or "")
        if not kind or not _KIND.match(kind):
            continue
        await insert_event(
            pool,
            telegram_id=telegram_id,
            source=source,
            kind=kind,
            label=str(raw.get("label") or ""),
            path=str(raw.get("path") or "") or None,
            payload=raw.get("payload") if isinstance(raw.get("payload"), dict) else {},
        )
        n += 1
    return n


def api_label(method: str, path: str) -> str:
    key = f"{method.upper()} {path}"
    if key in _API_LABELS:
        return _API_LABELS[key]
    # нормализуем id в path
    norm = re.sub(r"/\d{2,}", "/{id}", path)
    key2 = f"{method.upper()} {norm}"
    if key2 in _API_LABELS:
        return _API_LABELS[key2]
    if path.startswith("/api/paper/perp/positions/") and path.endswith("/close"):
        return "Закрытие фьючерса"
    if path.startswith("/api/paper/perp/positions/") and path.endswith("/tpsl"):
        return "Изменение TP/SL"
    if path.startswith("/api/paper/perp/orders/") and path.endswith("/cancel"):
        return "Отмена ордера"
    if path.startswith("/api/withdraw/") and path.endswith("/cancel"):
        return "Отмена вывода"
    if path.startswith("/api/deposit/") and path.endswith("/cancel"):
        return "Отмена депозита"
    return f"{method.upper()} {path}"


def should_log_request(method: str, path: str) -> bool:
    if not path.startswith("/api/"):
        return False
    if path.startswith("/api/activity"):
        return False
    if path.startswith("/api/admin/activity"):
        return False
    if path.startswith("/api/market/"):
        return False
    if path == "/api/auth/telegram":
        return True
    if method.upper() in ("POST", "PUT", "PATCH", "DELETE"):
        return True
    # редкие GET (без /api/paper/state — он поллится каждые несколько секунд)
    if method.upper() == "GET" and path in ("/api/wallet", "/api/referral", "/api/bot/history"):
        return True
    return False


async def fetch_events(
    pool: asyncpg.Pool,
    *,
    telegram_id: int | None = None,
    after_id: int = 0,
    limit: int = 80,
) -> list[dict]:
    limit = max(1, min(int(limit or 80), 200))
    after_id = max(0, int(after_id or 0))
    async with pool.acquire() as c:
        if telegram_id:
            rows = await c.fetch(
                "select id, telegram_id, source, kind, label, path, payload, created_at "
                "from wu.activity_events where telegram_id = $1 and id > $2 "
                "order by id asc limit $3",
                int(telegram_id),
                after_id,
                limit,
            )
        else:
            rows = await c.fetch(
                "select id, telegram_id, source, kind, label, path, payload, created_at "
                "from wu.activity_events where id > $1 "
                "order by id asc limit $2",
                after_id,
                limit,
            )
    out = []
    for r in rows:
        payload = r["payload"]
        if isinstance(payload, str):
            try:
                payload = json.loads(payload)
            except json.JSONDecodeError:
                payload = {}
        out.append(
            {
                "id": int(r["id"]),
                "telegramId": int(r["telegram_id"]),
                "source": r["source"],
                "kind": r["kind"],
                "label": r["label"],
                "path": r["path"],
                "payload": payload or {},
                "at": r["created_at"].isoformat(),
            }
        )
    return out
