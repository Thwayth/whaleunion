"""WhaleList: начисление % на основной USDT-баланс (ledger paper)."""
from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime, timezone
from decimal import Decimal

from services.listing_rate import monthly_rate
from services.paper_sync import credit_usdt, paper_usdt_balance

log = logging.getLogger("listing_accrual")

INTERVAL = int(os.getenv("LISTING_ACCRUAL_INTERVAL", "3600"))  # сек; ~1/720 месяца за тик при 3600
PERIODS_PER_MONTH = Decimal(os.getenv("LISTING_PERIODS_PER_MONTH", "720"))


async def _ensure_columns(pool):
    async with pool.acquire() as c:
        await c.execute(
            "alter table wu.admin_overrides add column if not exists whale_list_enabled boolean not null default false"
        )
        await c.execute(
            "alter table wu.admin_overrides add column if not exists last_listing_accrual_at timestamptz"
        )


async def accrue_once() -> int:
    from services.paper_sync import _paper_provider

    paper = await _paper_provider()
    if not paper:
        return 0
    pool = paper.pool
    await _ensure_columns(pool)
    now = datetime.now(timezone.utc)
    credited = 0
    async with pool.acquire() as c:
        rows = await c.fetch(
            """
            select o.telegram_id, o.listing_rate, o.last_listing_accrual_at
            from wu.admin_overrides o
            where o.whale_list_enabled = true
            """
        )
    for row in rows:
        tg = int(row["telegram_id"])
        bal = await paper_usdt_balance(tg)
        if bal <= 0:
            continue
        if row["listing_rate"] is not None:
            rate = Decimal(str(row["listing_rate"]))
        else:
            rate = monthly_rate(bal)
        if rate <= 0:
            continue
        last = row["last_listing_accrual_at"]
        if last and (now - last).total_seconds() < INTERVAL * 0.9:
            continue
        chunk = (bal * rate / Decimal("100") / PERIODS_PER_MONTH).quantize(Decimal("0.01"))
        if chunk < Decimal("0.01"):
            continue
        period_key = now.strftime("%Y%m%d%H")
        key = f"listing:{tg}:{period_key}"
        ok = await credit_usdt(tg, chunk, key)
        if ok:
            async with pool.acquire() as c:
                await c.execute(
                    "update wu.admin_overrides set last_listing_accrual_at = $2 where telegram_id = $1",
                    tg,
                    now,
                )
            credited += 1
            log.info("WhaleList +%s USDT tg=%s rate=%s%%", chunk, tg, rate)
    return credited


async def accrual_loop() -> None:
    log.info("WhaleList accrual loop every %ss", INTERVAL)
    while True:
        try:
            await accrue_once()
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("listing accrual failed")
        await asyncio.sleep(INTERVAL)
