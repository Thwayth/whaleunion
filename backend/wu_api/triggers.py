"""
Фоновый контроль открытых paper-позиций: ликвидация, SL, TP, исполнение лимиток.
Ключ идемпотентности `auto:{position_id}` — позицию нельзя закрыть автоматически дважды.

Цены:
  • TP / SL / лимитки — по живой ленте (livefeed): lastPrice + high/low минутных свечей
    с момента открытия. Малейшее касание уровня (в т.ч. фитилём) = срабатывание.
  • Ликвидация — по mark-цене рынка (без пролива), как на бирже.
  • Пролив (админский spike) по-прежнему перекрывает цену для TP/SL.
"""
import asyncio
import logging
import time

from . import livefeed
from .core import PaperExecutionProvider
from .db import CoreError
from .prices import SPIKES, active_spike, instrument_price, market_instrument_price

log = logging.getLogger("wu_api.triggers")


def _mark_for_tpsl(base, contract_size):
    """TP/SL — с учётом пролива (unit_price включает spike)."""
    return instrument_price(base, contract_size)


def _mark_for_liq(base, contract_size):
    """Ликвидация — только рынок, без пролива."""
    return market_instrument_price(base, contract_size)


def _ms(dt) -> int:
    try:
        return int(dt.timestamp() * 1000)
    except Exception:
        return 0


def _range(base, contract_size, since_ms):
    """
    (mark, hi, lo) для проверки TP/SL/лимиток.
    Пролив активен → его цена; есть живая лента → last и экстремумы с since_ms; иначе кэш.
    """
    if active_spike(base):
        mark = _mark_for_tpsl(base, contract_size)
        return mark, mark, mark
    ext = livefeed.extremes(base, contract_size, since_ms)
    if ext is not None:
        hi, lo, last = ext
        return last, hi, lo
    mark = _mark_for_tpsl(base, contract_size)
    return mark, mark, mark


def check_trigger(side: str, mark, liq, tp, sl, *, liq_mark=None, hi=None, lo=None):
    """
    Что сработало: (reason, price) или None. Порядок: ликвидация → SL → TP.
    hi/lo — экстремумы цены за период (касание фитилём); если не заданы — используется mark.
    """
    long = side == "long"
    lm = liq_mark if liq_mark is not None else mark
    hi = mark if hi is None else hi
    lo = mark if lo is None else lo
    if (lm <= liq) if long else (lm >= liq):
        return "liq", liq
    if sl is not None and ((lo <= sl) if long else (hi >= sl)):
        return "sl", sl
    if tp is not None and ((hi >= tp) if long else (lo <= tp)):
        return "tp", tp
    return None


def check_limit_fill(side: str, mark, limit_price, *, hi=None, lo=None) -> bool:
    """Limit entry (Bybit): Long buy when price <= limit; Short sell when price >= limit."""
    hi = mark if hi is None else hi
    lo = mark if lo is None else lo
    if side == "long":
        return lo <= limit_price
    return hi >= limit_price


def check_conditional_fill(side: str, mark, trigger_price, *, hi=None, lo=None) -> bool:
    """Stop-market entry (Bybit): Long when price >= trigger; Short when price <= trigger."""
    hi = mark if hi is None else hi
    lo = mark if lo is None else lo
    if side == "long":
        return hi >= trigger_price
    return lo <= trigger_price


async def _open_rows(provider: PaperExecutionProvider):
    async with provider.pool.acquire() as c:
        positions = await c.fetch(
            "select p.id, p.account_id, p.side, p.liq_price, p.tp, p.sl, p.opened_at, i.base, i.contract_size "
            "from wu.positions p join wu.instruments i on i.symbol = p.instrument where p.status = 'open'"
        )
        orders = await c.fetch(
            "select o.id, o.account_id, o.type, o.perp_side, o.limit_price, o.created_at, i.base, i.contract_size "
            "from wu.orders o join wu.instruments i on i.symbol = o.instrument "
            "where o.status = 'open' and o.type in ('limit', 'conditional') and o.intent = 'open' "
            "and o.perp_side is not null"
        )
    return positions, orders


async def run_limit_fills(provider: PaperExecutionProvider, rows) -> int:
    filled = 0
    for r in rows:
        if r["type"] != "limit":
            continue
        mark, hi, lo = _range(r["base"], r["contract_size"], _ms(r["created_at"]))
        if mark is None:
            continue
        if not check_limit_fill(r["perp_side"], mark, r["limit_price"], hi=hi, lo=lo):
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


async def run_conditional_fills(provider: PaperExecutionProvider, rows) -> int:
    filled = 0
    for r in rows:
        if r["type"] != "conditional":
            continue
        mark, hi, lo = _range(r["base"], r["contract_size"], _ms(r["created_at"]))
        if mark is None:
            continue
        if not check_conditional_fill(r["perp_side"], mark, r["limit_price"], hi=hi, lo=lo):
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


async def run_once(provider: PaperExecutionProvider, *, refresh_feed: bool = True) -> int:
    positions, orders = await _open_rows(provider)
    bases = {r["base"] for r in positions} | {r["base"] for r in orders}
    if refresh_feed:
        try:
            await livefeed.poll(bases)
        except Exception:
            log.exception("livefeed poll failed")
        livefeed.forget_except(bases)

    await run_limit_fills(provider, orders)
    await run_conditional_fills(provider, orders)

    closed = 0
    for r in positions:
        mark, hi, lo = _range(r["base"], r["contract_size"], _ms(r["opened_at"]))
        liq_mark = _mark_for_liq(r["base"], r["contract_size"])
        if mark is None:
            continue
        hit = check_trigger(r["side"], mark, r["liq_price"], r["tp"], r["sl"], liq_mark=liq_mark, hi=hi, lo=lo)
        if not hit:
            continue
        reason, price = hit
        try:
            await provider.close_position(r["account_id"], f"auto:{r['id']}", str(r["id"]), reason=reason, price=price)
            closed += 1
            log.info("auto-close %s: %s @ %s (last=%s hi=%s lo=%s)", r["id"], reason, price, mark, hi, lo)
        except CoreError as e:
            if e.code != "WU409":  # уже закрыта пользователем — это нормально
                log.warning("auto-close %s failed: %s", r["id"], e.message)
        except Exception:
            log.exception("auto-close %s crashed", r["id"])
    return closed


async def run_during_spike(provider: PaperExecutionProvider, duration_ms: int) -> None:
    """Пока активен пролив — частые проверки TP/SL без опроса MEXC (цену задаёт spike)."""
    deadline = time.monotonic() + max(0.5, duration_ms / 1000) + 0.35
    while time.monotonic() < deadline:
        try:
            await run_once(provider, refresh_feed=False)
        except Exception:
            log.exception("spike trigger burst failed")
        await asyncio.sleep(0.08)


async def trigger_loop(provider: PaperExecutionProvider, interval: float) -> None:
    while True:
        started = time.monotonic()
        try:
            await run_once(provider)
        except Exception:
            log.exception("trigger loop iteration failed")
        has_spike = any(active_spike(k) for k in list(SPIKES.keys()))
        spent = time.monotonic() - started
        await asyncio.sleep(0.12 if has_spike else max(0.2, interval - spent))
