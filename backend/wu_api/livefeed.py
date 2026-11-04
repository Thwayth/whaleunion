"""
Живая лента цен для триггеров TP/SL и лимиток.

Основной кэш MEXC (mexc._cache) обновляется раз в 45 с и хранит mark-цену — для
TP/SL этого мало: касание фитилём между снимками теряется. Здесь по инструментам,
где есть открытые позиции/ордера, каждые ~2 с опрашиваем:
  • тикер контракта → lastPrice (цена последней сделки),
  • минутные свечи → high/low (ловим фитили между опросами).

extremes() отдаёт максимум/минимум цены с момента открытия позиции — именно
по ним и проверяется TP/SL: малейшее касание = срабатывание.
"""
from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from decimal import Decimal

from . import mexc
from .prices import STABLES

log = logging.getLogger("wu_api.livefeed")

_HEADERS = {"User-Agent": "WhaleUnion/1.0"}
_TICKS_KEEP_MS = 15 * 60_000     # сколько храним тики lastPrice
_CANDLES_KEEP = 6                # сколько минутных свечей храним
_MAX_AGE_MS = 20_000             # старше — данные считаем устаревшими, fallback на кэш
_BATCH = 8                       # инструментов за один залп запросов (лимиты MEXC)

# base -> {"last": float|None, "ts": ms, "ticks": deque[(ms, unit_price)], "candles": {open_ms: (high, low)}}
_state: dict[str, dict] = {}


def _symbol(base: str) -> tuple[str | None, float]:
    """Символ контракта MEXC и множитель (1000PEPE → цена за 1000 монет)."""
    row = mexc._cache["futures_by_base"].get(base)
    if not row:
        return None, 1.0
    cb = str(row.get("contractBase") or base)
    try:
        mult = float(row.get("contractMult") or 1.0)
    except (TypeError, ValueError):
        mult = 1.0
    return f"{cb}_USDT", (mult if mult > 0 else 1.0)


def _st(base: str) -> dict:
    return _state.setdefault(base, {"last": None, "ts": 0, "ticks": deque(), "candles": {}})


async def _poll_ticker(session, base: str, sym: str, mult: float, now: int) -> None:
    raw = await mexc._fetch_json(session, f"https://contract.mexc.com/api/v1/contract/ticker?symbol={sym}")
    data = raw.get("data") if isinstance(raw, dict) else None
    if isinstance(data, list):
        data = data[0] if data else None
    if not isinstance(data, dict):
        return
    try:
        last = float(data.get("lastPrice") or 0)
    except (TypeError, ValueError):
        return
    if last <= 0:
        return
    st = _st(base)
    unit = last / mult
    st["last"], st["ts"] = unit, now
    st["ticks"].append((now, unit))


async def _poll_klines(session, base: str, sym: str, mult: float, now: int) -> None:
    # текущая и предыдущая минутные свечи: high/low покрывают фитили между опросами
    start_sec = (now // 60_000 - 2) * 60
    raw = await mexc._fetch_json(
        session, f"https://contract.mexc.com/api/v1/contract/kline/{sym}?interval=Min1&start={start_sec}"
    )
    data = raw.get("data") if isinstance(raw, dict) and raw.get("success") else None
    if not isinstance(data, dict):
        return
    times, highs, lows = data.get("time") or [], data.get("high") or [], data.get("low") or []
    st = _st(base)
    for i in range(min(len(times), len(highs), len(lows))):
        try:
            t = int(times[i])
            h, l = float(highs[i]) / mult, float(lows[i]) / mult
        except (TypeError, ValueError):
            continue
        if t < 1e12:
            t *= 1000
        prev = st["candles"].get(t)
        st["candles"][t] = (max(h, prev[0]), min(l, prev[1])) if prev else (h, l)


async def _poll_one(session, base: str) -> None:
    sym, mult = _symbol(base)
    if not sym:
        return
    now = int(time.time() * 1000)
    results = await asyncio.gather(
        _poll_ticker(session, base, sym, mult, now),
        _poll_klines(session, base, sym, mult, now),
        return_exceptions=True,
    )
    for r in results:
        if isinstance(r, Exception):
            log.debug("livefeed %s: %s", base, r)
    st = _state.get(base)
    if not st:
        return
    cutoff = now - _TICKS_KEEP_MS
    while st["ticks"] and st["ticks"][0][0] < cutoff:
        st["ticks"].popleft()
    if len(st["candles"]) > _CANDLES_KEEP:
        for k in sorted(st["candles"])[:-_CANDLES_KEEP]:
            st["candles"].pop(k, None)


async def poll(bases) -> None:
    """Обновить живые цены по списку базовых активов."""
    todo = sorted({b for b in bases if b and b not in STABLES})
    if not todo:
        return
    aiohttp = __import__("aiohttp")
    async with aiohttp.ClientSession(headers=_HEADERS) as session:
        for i in range(0, len(todo), _BATCH):
            chunk = todo[i:i + _BATCH]
            await asyncio.gather(*(_poll_one(session, b) for b in chunk), return_exceptions=True)
            if i + _BATCH < len(todo):
                await asyncio.sleep(0.4)


def forget_except(bases) -> None:
    """Убрать из памяти инструменты, по которым больше нет открытых позиций/ордеров."""
    keep = set(bases)
    for b in list(_state):
        if b not in keep:
            _state.pop(b, None)


def _q(unit: float, contract_size) -> Decimal:
    return Decimal(f"{unit:.10g}") * Decimal(contract_size)


def extremes(base: str, contract_size, since_ms: int) -> tuple[Decimal, Decimal, Decimal] | None:
    """
    (high, low, last) в цене контракта с момента since_ms (открытие позиции / создание ордера).
    None — живых данных нет или они устарели → вызывающий код берёт цену из кэша.
    Учитываются тики lastPrice после since_ms и минутные свечи, целиком начавшиеся после since_ms.
    """
    st = _state.get(base)
    if not st or st["last"] is None:
        return None
    if time.time() * 1000 - st["ts"] > _MAX_AGE_MS:
        return None
    last = st["last"]
    hi = lo = last
    for ts, p in st["ticks"]:
        if ts >= since_ms:
            if p > hi:
                hi = p
            if p < lo:
                lo = p
    for t, (h, l) in st["candles"].items():
        if t >= since_ms:
            if h > hi:
                hi = h
            if l < lo:
                lo = l
    return _q(hi, contract_size), _q(lo, contract_size), _q(last, contract_size)
