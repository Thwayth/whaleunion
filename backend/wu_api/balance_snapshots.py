"""Почасовые снимки USDT для графика баланса."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from .bot_pool import paper_usdt_available

_PERIOD_HOURS = {"24h": 24, "7d": 24 * 7, "30d": 24 * 30, "all": 24 * 365 * 10}


def _period_since(period: str) -> datetime | None:
    key = (period or "7d").strip().lower()
    hours = _PERIOD_HOURS.get(key)
    if hours is None:
        hours = _PERIOD_HOURS["7d"]
    if key == "all":
        return None
    return datetime.now(timezone.utc) - timedelta(hours=hours)


async def maybe_record_snapshot(pool, account_id: int, snapshot: dict | None) -> None:
    if not pool or account_id <= 0:
        return
    bal = paper_usdt_available(snapshot)
    async with pool.acquire() as conn:
        last = await conn.fetchrow(
            "select captured_at from wu.balance_snapshots "
            "where account_id = $1 order by captured_at desc limit 1",
            account_id,
        )
        if last and last["captured_at"]:
            age = datetime.now(timezone.utc) - last["captured_at"].replace(tzinfo=timezone.utc)
            if age.total_seconds() < 3600:
                return
        await conn.execute(
            "insert into wu.balance_snapshots (account_id, usdt_balance) values ($1, $2)",
            account_id,
            bal,
        )


async def fetch_balance_history(pool, account_id: int, period: str = "7d") -> dict:
    if not pool:
        return {"points": [], "source": "snapshots"}
    since = _period_since(period)
    async with pool.acquire() as conn:
        if since:
            rows = await conn.fetch(
                "select extract(epoch from captured_at) * 1000 as t, usdt_balance::float as balance "
                "from wu.balance_snapshots "
                "where account_id = $1 and captured_at >= $2 "
                "order by captured_at asc",
                account_id,
                since,
            )
        else:
            rows = await conn.fetch(
                "select extract(epoch from captured_at) * 1000 as t, usdt_balance::float as balance "
                "from wu.balance_snapshots "
                "where account_id = $1 "
                "order by captured_at asc "
                "limit 500",
                account_id,
            )
    points = [{"t": int(r["t"]), "balance": float(r["balance"])} for r in rows]
    return {"points": points, "source": "snapshots"}