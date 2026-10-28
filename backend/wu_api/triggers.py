"""
Фоновый контроль открытых paper-позиций: ликвидация, SL, TP.
Ключ идемпотентности `auto:{position_id}` — позицию нельзя закрыть автоматически дважды.
"""
import asyncio
import logging

from .core import PaperExecutionProvider
from .db import CoreError
import time

from .prices import SPIKES, active_spike, instrument_price, market_instrument_price


def _mark_for_tpsl(base, contract_size):
    """TP/SL — с учётом пролива (unit_price включает spike)."""
    return instrument_price(base, contract_size)


def _mark_for_liq(base, contract_size):
    """Ликвидация — только рынок, без пролива."""
    return market_instrument_price(base, contract_size)

log = logging.getLogger("wu_api.triggers")


def check_trigger(side: str, mark, liq, tp, sl, *, liq_mark=None):
    """Что сработало: (reason, price) или None. Порядок: ликвидация → SL → TP."""
    long = side == "long"
    lm = liq_mark if liq_mark is not None else mark
    if (lm <= liq) if long else (lm >= liq):
        return "liq", liq
    if sl is not None and ((mark <= sl) if long else (mark >= sl)):
        return "sl", sl
    if tp is not None and ((mark >= tp) if long else (mark <= tp)):
        return "tp", tp
    return None


def check_limit_fill(side: str, mark, limit_price) -> bool:
    """Limit entry (Bybit): Long buy when mark <= limit; Short sell when mark >= limit."""
    if side == "long":
        return mark <= limit_price
    return mark >= limit_price


def check_conditional_fill(side: str, mark, trigger_price) -> bool:
    """Stop-market entry (Bybit): Long when mark >= trigger; Short when mark <= trigger."""
    if side == "long":
        return mark >= trigger_price
    return mark <= trigger_price


async def run_limit_fills(provider: PaperExecutionProvider) -> int:
    async with provider.pool.acquire() as c:
        rows = await c.fetch(
            "select o.id, o.account_id, o.perp_side, o.limit_price, i.base, i.contract_size "
            "from wu.orders o join wu.instruments i on i.symbol = o.instrument "
            "where o.status = 'open' and o.type = 'limit' and o.intent = 'open' and o.perp_side is not null"
        )
    filled = 0
    for r in rows:
        mark = _mark_for_liq(r["base"], r["contract_size"])
        if mark is None:
            continue
        if not check_limit_fill(r["perp_side"], mark, r["limit_price"]):
            continue
        try:
            await provider.fill_perp_limit(r["account_id"], str(r["id"]), r["limit_price"])
            filled += 1
        except CoreError as e:
            if e.code != "WU409":
                log.warning("limit-fill %s failed: %s", r["id"], e.message)
        except Exception:
            log.exception("limit-fill %s crashed", r["id"])
    return filled


async def run_conditional_fills(provider: PaperExecutionProvider) -> int:
    async with provider.pool.acquire() as c:
        rows = await c.fetch(
            "select o.id, o.account_id, o.perp_side, o.limit_price, i.base, i.contract_size "
            "from wu.orders o join wu.instruments i on i.symbol = o.instrument "
            "where o.status = 'open' and o.type = 'conditional' and o.intent = 'open' and o.perp_side is not null"
        )
    filled = 0
    for r in rows:
        mark = _mark_for_liq(r["base"], r["contract_size"])
        if mark is None:
            continue
        if not check_conditional_fill(r["perp_side"], mark, r["limit_price"]):
            continue
        try:
            await provider.fill_perp_conditional(r["account_id"], str(r["id"]), mark)
            filled += 1
        except CoreError as e:
            if e.code != "WU409":
                log.warning("conditional-fill %s failed: %s", r["id"], e.message)
        except Exception:
            log.exception("conditional-fill %s crashed", r["id"])
    return filled


async def run_once(provider: PaperExecutionProvider) -> int:
    await run_limit_fills(provider)
    await run_conditional_fills(provider)
    async with provider.pool.acquire() as c:
        rows = await c.fetch(
            "select p.id, p.account_id, p.side, p.liq_price, p.tp, p.sl, i.base, i.contract_size "
            "from wu.positions p join wu.instruments i on i.symbol = p.instrument where p.status = 'open'"
        )
    closed = 0
    for r in rows:
        mark = _mark_for_tpsl(r["base"], r["contract_size"])
        liq_mark = _mark_for_liq(r["base"], r["contract_size"])
        if mark is None:
            continue
        hit = check_trigger(r["side"], mark, r["liq_price"], r["tp"], r["sl"], liq_mark=liq_mark)
        if not hit:
            continue
        reason, price = hit
        try:
            await provider.close_position(r["account_id"], f"auto:{r['id']}", str(r["id"]), reason=reason, price=price)
            closed += 1
        except CoreError as e:
            if e.code != "WU409":  # уже закрыта пользователем — это нормально
                log.warning("auto-close %s failed: %s", r["id"], e.message)
        except Exception:
            log.exception("auto-close %s crashed", r["id"])
    return closed


async def run_during_spike(provider: PaperExecutionProvider, duration_ms: int) -> None:
    """Пока активен пролив — частые проверки TP/SL (основной loop раз в ~3 с их не ловит)."""
    deadline = time.monotonic() + max(0.5, duration_ms / 1000) + 0.35
    while time.monotonic() < deadline:
        try:
            await run_once(provider)
        except Exception:
            log.exception("spike trigger burst failed")
        await asyncio.sleep(0.08)


async def trigger_loop(provider: PaperExecutionProvider, interval: float) -> None:
    while True:
        try:
            await run_once(provider)
        except Exception:
            log.exception("trigger loop iteration failed")
        has_spike = any(active_spike(k) for k in list(SPIKES.keys()))
        await asyncio.sleep(0.12 if has_spike else interval)
