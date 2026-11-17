"""Почасовые снимки equity для графика баланса (cron, не hot path).

Net flow (вычитается из change.abs):
  • wallet: credited deposits − paid withdrawals
  • ledger (paper, USDT available): admin-set:*, referral:*, system:initial-grant*

Не поток (доход / торговля, в net flow не входят):
  • listing:*, admin-listing:* — начисление WhaleList / listingRate
  • deposit:*, withdraw:hold, withdraw:release — уже учтено wallet или внутренний резерв
  • perp_*, swap, spot_trade, bot:* — PnL и маржа
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable

from .bot_pool import paper_equity

log = logging.getLogger("wu_api")

_PERIOD_HOURS = {"24h": 24, "7d": 24 * 7, "30d": 24 * 30, "all": 24 * 365 * 10}

_EQUITY_WHERE = "account_id = $1 and equity is not null"
_EQUITY_SINCE = "account_id = $1 and equity is not null and captured_at >= $2"


def _period_since(period: str) -> datetime | None:
    key = (period or "7d").strip().lower()
    if key == "all":
        return None
    hours = _PERIOD_HOURS.get(key, _PERIOD_HOURS["7d"])
    return datetime.now(timezone.utc) - timedelta(hours=hours)


async def maybe_record_snapshot(pool, account_id: int, snapshot: dict | None) -> None:
    if not pool or account_id <= 0:
        return
    eq = paper_equity(snapshot)
    async with pool.acquire() as conn:
        last = await conn.fetchrow(
            "select captured_at from wu.balance_snapshots "
            "where account_id = $1 and equity is not null order by captured_at desc limit 1",
            account_id,
        )
        if last and last["captured_at"]:
            age = datetime.now(timezone.utc) - last["captured_at"].replace(tzinfo=timezone.utc)
            if age.total_seconds() < 3600:
                return
        await conn.execute(
            "insert into wu.balance_snapshots (account_id, equity) values ($1, $2)",
            account_id,
            eq,
        )


async def _telegram_for_account(conn, account_id: int) -> int | None:
    row = await conn.fetchrow(
        "select u.telegram_id from wu.accounts a "
        "join wu.users u on u.id = a.user_id where a.id = $1",
        account_id,
    )
    if not row or row["telegram_id"] is None:
        return None
    try:
        return int(row["telegram_id"])
    except (TypeError, ValueError):
        return None


async def _wallet_cashflow(conn, telegram_id: int, since: datetime | None) -> float:
    """Пополнения − выводы (wallet, без дублей deposit:* в ledger)."""
    if telegram_id <= 0:
        return 0.0
    if since is None:
        dep = await conn.fetchval(
            "select coalesce(sum(amount), 0) from wallet.deposits "
            "where telegram_id = $1 and status = 'credited'",
            telegram_id,
        )
        wd = await conn.fetchval(
            "select coalesce(sum(amount), 0) from wallet.withdrawals "
            "where telegram_id = $1 and status = 'paid'",
            telegram_id,
        )
    else:
        dep = await conn.fetchval(
            "select coalesce(sum(amount), 0) from wallet.deposits "
            "where telegram_id = $1 and status = 'credited' and credited_at >= $2",
            telegram_id,
            since,
        )
        wd = await conn.fetchval(
            "select coalesce(sum(amount), 0) from wallet.withdrawals "
            "where telegram_id = $1 and status = 'paid' and decided_at >= $2",
            telegram_id,
            since,
        )
    return float(dep or 0) - float(wd or 0)


async def _ledger_external_flow(conn, account_id: int, since: datetime | None) -> float:
    """Ручной админ, рефералка, стартовый грант — без listing и deposit:."""
    if since is None:
        val = await conn.fetchval(
            """
            select coalesce(sum(
              case when le.side = 'C' then le.amount else -le.amount end
            ), 0)::float
            from wu.ledger_transactions lt
            join wu.ledger_entries le on le.tx_id = lt.id
            join wu.ledger_accounts la on la.id = le.ledger_account_id
            where lt.account_id = $1
              and la.book = 'paper'
              and la.asset = 'USDT'
              and la.kind = 'available'
              and (
                lt.operation_key like 'admin-set:%'
                or lt.operation_key like 'referral:%'
                or lt.operation_key like 'system:initial-grant%'
              )
            """,
            account_id,
        )
    else:
        val = await conn.fetchval(
            """
            select coalesce(sum(
              case when le.side = 'C' then le.amount else -le.amount end
            ), 0)::float
            from wu.ledger_transactions lt
            join wu.ledger_entries le on le.tx_id = lt.id
            join wu.ledger_accounts la on la.id = le.ledger_account_id
            where lt.account_id = $1
              and la.book = 'paper'
              and la.asset = 'USDT'
              and la.kind = 'available'
              and lt.created_at >= $2
              and (
                lt.operation_key like 'admin-set:%'
                or lt.operation_key like 'referral:%'
                or lt.operation_key like 'system:initial-grant%'
              )
            """,
            account_id,
            since,
        )
    return float(val or 0)


async def _period_net_flow(conn, account_id: int, telegram_id: int | None, since: datetime | None) -> float:
    wallet = await _wallet_cashflow(conn, telegram_id or 0, since) if telegram_id else 0.0
    ledger = await _ledger_external_flow(conn, account_id, since)
    return wallet + ledger


def _compute_change(points: list[dict], equity_now: float | None, net_flow: float) -> dict | None:
    if len(points) < 2:
        return None
    start = float(points[0]["balance"])
    end = float(equity_now) if equity_now is not None else float(points[-1]["balance"])
    adj = end - start - net_flow
    pct = (adj / start * 100.0) if start > 0 else 0.0
    return {"abs": round(adj, 8), "pct": round(pct, 6)}


async def fetch_balance_history(
    pool,
    account_id: int,
    period: str = "7d",
    equity_now: float | None = None,
) -> dict:
    if not pool:
        return {"points": [], "source": "snapshots", "change": None}
    since = _period_since(period)
    async with pool.acquire() as conn:
        if since:
            rows = await conn.fetch(
                "select extract(epoch from captured_at) * 1000 as t, equity::float as balance "
                "from wu.balance_snapshots "
                f"where {_EQUITY_SINCE} "
                "order by captured_at asc",
                account_id,
                since,
            )
        else:
            rows = await conn.fetch(
                "select extract(epoch from captured_at) * 1000 as t, equity::float as balance "
                "from wu.balance_snapshots "
                f"where {_EQUITY_WHERE} "
                "order by captured_at asc "
                "limit 500",
                account_id,
            )
        tg = await _telegram_for_account(conn, account_id)
        net_flow = await _period_net_flow(conn, account_id, tg, since)
    points = [{"t": int(r["t"]), "balance": float(r["balance"])} for r in rows]
    change = _compute_change(points, equity_now, net_flow)
    return {"points": points, "source": "snapshots", "change": change}


async def snapshot_stats(pool) -> dict:
    if not pool:
        return {"ok": False, "reason": "no_pool"}
    async with pool.acquire() as conn:
        last = await conn.fetchval(
            "select max(captured_at) from wu.balance_snapshots where equity is not null"
        )
        rows_24h = await conn.fetchval(
            "select count(*)::int from wu.balance_snapshots "
            "where equity is not null and captured_at > now() - interval '24 hours'"
        )
        accounts_24h = await conn.fetchval(
            "select count(distinct account_id)::int from wu.balance_snapshots "
            "where equity is not null and captured_at > now() - interval '24 hours'"
        )
    return {
        "ok": True,
        "lastCapturedAt": last.isoformat() if last else None,
        "rowsLast24h": rows_24h or 0,
        "distinctAccountsLast24h": accounts_24h or 0,
    }


async def snapshot_all_paper_accounts(
    pool,
    state_for_account: Callable[[int], Awaitable[dict | None]],
) -> dict:
    if not pool:
        return {"ok": False, "recorded": 0, "reason": "no_pool"}
    async with pool.acquire() as conn:
        rows = await conn.fetch("select id from wu.accounts where book = 'paper' order by id")
    recorded = 0
    errors = 0
    for row in rows:
        account_id = int(row["id"])
        try:
            snap = await state_for_account(account_id)
            await maybe_record_snapshot(pool, account_id, snap)
            recorded += 1
        except Exception:
            errors += 1
            log.exception("balance_snapshot_cron account=%s", account_id)
    stats = await snapshot_stats(pool)
    return {
        "ok": True,
        "recorded": recorded,
        "errors": errors,
        "accounts": len(rows),
        **{k: stats[k] for k in ("lastCapturedAt", "rowsLast24h", "distinctAccountsLast24h") if k in stats},
    }