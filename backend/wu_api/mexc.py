"""Кэш рынков и цен MEXC (спот + USDT-перпетуалы) для терминала и серверного оракула."""
from __future__ import annotations

import asyncio
import logging
import time
from decimal import Decimal
from typing import Any


log = logging.getLogger("wu_api.mexc")

MAJOR_BASES = frozenset({
    "BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT",
    "TON", "LTC", "SUI", "APT", "NEAR", "TRX", "WLD", "TAO", "XLM", "INJ",
    "ATOM", "FIL", "ICP", "UNI", "AAVE", "OP", "ARB", "SEI", "TIA", "ENA",
    "PENDLE", "JUP", "W", "ONDO", "FET", "RENDER", "GRT", "IMX", "STX", "RUNE",
})

THOUSAND_CONTRACT = frozenset({"SHIB", "PEPE", "BONK", "FLOKI", "BABYDOGE"})

_cache: dict[str, Any] = {
    "updated_at": 0.0,
    "spot_by_base": {},
    "futures_by_base": {},
    "payload": None,
}
_lock = asyncio.Lock()
_REFRESH_SEC = 45


def _qty_step(price: float) -> float:
    if price >= 10000:
        return 0.001
    if price >= 100:
        return 0.01
    if price >= 1:
        return 0.1
    if price >= 0.01:
        return 1.0
    return 1000.0


def _price_tick_fallback(display_price: float) -> float:
    if display_price >= 10000:
        return 0.1
    if display_price >= 100:
        return 0.01
    if display_price >= 1:
        return 0.001
    if display_price >= 0.01:
        return 0.0001
    return 0.0000001


def _make_pair(
    base: str,
    kind: str,
    price: float,
    change: float,
    max_leverage: int,
    quote_vol: float,
    *,
    high24: float | None = None,
    low24: float | None = None,
    mark_price: float | None = None,
    funding_rate: float | None = None,
    price_tick: float | None = None,
    contract_mult: float | None = None,
    contract_base: str | None = None,
) -> dict:
    if kind == "futures":
        mult = float(contract_mult) if contract_mult and contract_mult > 1 else (
            1000.0 if base in THOUSAND_CONTRACT else 1.0
        )
        cb = contract_base or (f"1000{base}" if mult > 1 else base)
    else:
        mult = 1.0
        cb = base
    contract_base = cb
    display_price = price * mult
    group = "major" if base in MAJOR_BASES else "meme"
    step = _qty_step(display_price)
    if kind == "spot":
        step = step / 100.0
    pt = float(price_tick) if price_tick and price_tick > 0 else _price_tick_fallback(display_price)
    return {
        "key": f"{kind}:{base}",
        "kind": kind,
        "base": base,
        "contractBase": contract_base,
        "mult": mult,
        "symbol": f"{contract_base}USDT",
        "name": base,
        "group": group,
        "price": display_price,
        "change": change,
        "change24h": change,
        "step": step,
        "priceTick": pt,
        "maxLeverage": max_leverage if kind == "futures" else 1,
        "quoteVolume": quote_vol,
        "high24": (high24 or price) * mult,
        "low24": (low24 or price) * mult,
        "markPrice": (mark_price or price) * mult,
        "fundingRate": funding_rate if funding_rate is not None else 0.0,
        "fromMexc": True,
    }


def _split_pairs(pairs: list[dict]) -> dict[str, list[dict]]:
    major = [p for p in pairs if p["group"] == "major"]
    meme = sorted([p for p in pairs if p["group"] == "meme"], key=lambda p: -p.get("quoteVolume", 0))
    return {"major": major, "meme": meme}


def spot_price(base: str) -> float | None:
    row = _cache["spot_by_base"].get(base)
    if not row:
        row = _cache["futures_by_base"].get(base)
    return None if not row else float(row["price"])


def futures_mark_price(base: str) -> float | None:
    """Mark/fair для perp-триггеров — приоритет markPrice контракта MEXC."""
    row = _cache["futures_by_base"].get(base)
    if not row:
        return spot_price(base)
    mark = row.get("markPrice") or row.get("price")
    return None if mark is None else float(mark)


async def _fetch_json(session, url: str) -> Any:
    async with session.get(url, timeout=25) as resp:
        if resp.status != 200:
            raise RuntimeError(f"{url} -> {resp.status}")
        return await resp.json()


async def refresh() -> dict[str, Any]:
    aiohttp = __import__("aiohttp")
    spot_by_base: dict[str, dict] = {}
    futures_by_base: dict[str, dict] = {}
    async with aiohttp.ClientSession(headers={"User-Agent": "WhaleUnion/1.0"}) as session:
        spot_task = _fetch_json(session, "https://api.mexc.com/api/v3/ticker/24hr")
        fut_detail_task = _fetch_json(session, "https://contract.mexc.com/api/v1/contract/detail")
        fut_tick_task = _fetch_json(session, "https://contract.mexc.com/api/v1/contract/ticker")
        spot_rows, fut_detail_raw, fut_tick_raw = await asyncio.gather(spot_task, fut_detail_task, fut_tick_task)

    if isinstance(spot_rows, list):
        for row in spot_rows:
            sym = str(row.get("symbol") or "")
            if not sym.endswith("USDT") or sym.count("USDT") != 1:
                continue
            base = sym[:-4]
            if not base or len(base) > 16:
                continue
            try:
                price = float(row.get("lastPrice") or 0)
                change = float(row.get("priceChangePercent") or 0)
                qv = float(row.get("quoteVolume") or 0)
            except (TypeError, ValueError):
                continue
            if price <= 0:
                continue
            try:
                hi = float(row.get("highPrice") or price)
                lo = float(row.get("lowPrice") or price)
            except (TypeError, ValueError):
                hi, lo = price, price
            spot_by_base[base] = {"price": price, "change": change, "quoteVolume": qv, "high24": hi, "low24": lo}

    lev_by_symbol: dict[str, int] = {}
    price_unit_by_symbol: dict[str, float] = {}
    if isinstance(fut_detail_raw, dict) and fut_detail_raw.get("success") and isinstance(fut_detail_raw.get("data"), list):
        for item in fut_detail_raw["data"]:
            sym = str(item.get("symbol") or "")
            if not sym.endswith("_USDT"):
                continue
            base = sym.replace("_USDT", "")
            try:
                lev = int(item.get("maxLeverage") or item.get("maxLeverageLevel") or 50)
            except (TypeError, ValueError):
                lev = 50
            lev_by_symbol[base] = max(1, min(lev, 500))
            try:
                pu = float(item.get("priceUnit") or item.get("priceTick") or 0)
                if pu > 0:
                    price_unit_by_symbol[base] = pu
            except (TypeError, ValueError):
                pass
            try:
                cs = float(item.get("contractSize") or item.get("contract_size") or 0)
                if cs > 0:
                    _contract_size_by_base[base] = cs
            except (TypeError, ValueError):
                pass

    def _fut_base(sym: str) -> tuple[str, float]:
        raw = sym.replace("_USDT", "")
        if raw.startswith("1000") and len(raw) > 4:
            return raw[4:], 1000.0
        return raw, 1.0

    if isinstance(fut_tick_raw, dict) and fut_tick_raw.get("success") and isinstance(fut_tick_raw.get("data"), list):
        for row in fut_tick_raw["data"]:
            sym = str(row.get("symbol") or "")
            if not sym.endswith("_USDT"):
                continue
            base, mult = _fut_base(sym)
            try:
                price = float(row.get("lastPrice") or row.get("fairPrice") or 0)
                change = float(row.get("riseFallRate") or 0) * 100.0
                qv = float(row.get("volume24") or row.get("amount24") or 0)
            except (TypeError, ValueError):
                continue
            if price <= 0:
                continue
            lev_key = sym.replace("_USDT", "")
            try:
                hi = float(row.get("high24Price") or row.get("high24") or price)
                lo = float(row.get("lower24Price") or row.get("low24Price") or price)
                mark = float(row.get("fairPrice") or row.get("indexPrice") or price)
                fr = float(row.get("fundingRate") or 0)
            except (TypeError, ValueError):
                hi, lo, mark, fr = price, price, price, 0.0
            unit = price / mult if mult > 1 else price
            contract_base = lev_key
            futures_by_base[base] = {
                "price": unit,
                "change": change,
                "quoteVolume": qv,
                "maxLeverage": lev_by_symbol.get(lev_key, lev_by_symbol.get(base, 50)),
                "high24": hi / mult if mult > 1 else hi,
                "low24": lo / mult if mult > 1 else lo,
                "markPrice": mark / mult if mult > 1 else mark,
                "fundingRate": fr,
                "contractMult": mult,
                "contractBase": contract_base,
            }

    spot_pairs = [
        _make_pair(
            b, "spot", v["price"], v["change"], 1, v["quoteVolume"],
            high24=v.get("high24"), low24=v.get("low24"), mark_price=v["price"],
        )
        for b, v in spot_by_base.items()
    ]
    fut_pairs = []
    for b, v in futures_by_base.items():
        contract_base = str(v.get("contractBase") or b)
        cm = float(v.get("contractMult") or 1.0)
        pt = price_unit_by_symbol.get(contract_base) or price_unit_by_symbol.get(b)
        fut_pairs.append(
            _make_pair(
                b,
                "futures",
                v["price"],
                v["change"],
                int(v.get("maxLeverage") or 50),
                v["quoteVolume"],
                high24=v.get("high24"),
                low24=v.get("low24"),
                mark_price=v.get("markPrice"),
                funding_rate=v.get("fundingRate"),
                price_tick=pt,
                contract_mult=cm,
                contract_base=contract_base,
            )
        )

    payload = {
        "serverTime": int(time.time() * 1000),
        "source": "MEXC",
        "spot": _split_pairs(spot_pairs),
        "futures": _split_pairs(fut_pairs),
    }
    async with _lock:
        _cache["updated_at"] = time.time()
        _cache["spot_by_base"] = spot_by_base
        _cache["futures_by_base"] = futures_by_base
        _cache["payload"] = payload
    return payload


def max_leverage_for_instrument(instrument: str) -> int | None:
    """contract symbol BTC-USDT-PERP / 1000PEPE-USDT-PERP → max leverage из кэша MEXC."""
    if not instrument.endswith("-USDT-PERP"):
        return None
    contract_base = instrument[: -len("-USDT-PERP")]
    base = contract_base[4:] if contract_base.startswith("1000") and len(contract_base) > 4 else contract_base
    row = _cache.get("futures_by_base", {}).get(base)
    if not row:
        return None
    return int(row.get("maxLeverage") or 50)


async def sync_instruments_to_db(pool, payload: dict | None = None) -> int:
    """Подтянуть max_leverage и недостающие perp-инструменты из кэша MEXC."""
    data = payload or _cache.get("payload")
    if not pool or not data:
        return 0
    pairs = (data.get("futures") or {}).get("major", []) + (data.get("futures") or {}).get("meme", [])
    updated = 0
    async with pool.acquire() as c:
        for p in pairs:
            base = str(p.get("base") or "")
            if not base or len(base) > 12:
                continue
            contract_base = str(p.get("contractBase") or base)
            try:
                mult = int(p.get("mult") or 1)
                lev = max(1, min(int(p.get("maxLeverage") or 50), 500))
            except (TypeError, ValueError):
                continue
            sym = f"{contract_base}-USDT-PERP"
            await c.execute(
                "insert into wu.assets (code, scale) values ($1, 8) on conflict (code) do nothing",
                base,
            )
            await c.execute(
                """
                insert into wu.instruments (symbol, kind, base, quote, contract_size, qty_step, min_notional, max_leverage)
                values ($1, 'perp', $2, 'USDT', $3, 0.000000000000000001, 5, $4)
                on conflict (symbol) do update set max_leverage = excluded.max_leverage
                """,
                sym,
                base,
                Decimal(str(mult)),
                lev,
            )
            updated += 1
    return updated


async def ensure_perp_instrument(pool, instrument: str) -> None:
    """Перед открытием позиции — upsert инструмента и leverage с MEXC."""
    if not pool or not instrument.endswith("-USDT-PERP"):
        return
    lev = max_leverage_for_instrument(instrument)
    if lev is None:
        return
    contract_base = instrument[: -len("-USDT-PERP")]
    mult = 1000 if contract_base.startswith("1000") and len(contract_base) > 4 else 1
    base = contract_base[4:] if mult == 1000 else contract_base
    async with pool.acquire() as c:
        await c.execute(
            "insert into wu.assets (code, scale) values ($1, 8) on conflict (code) do nothing",
            base,
        )
        await c.execute(
            """
            insert into wu.instruments (symbol, kind, base, quote, contract_size, qty_step, min_notional, max_leverage)
            values ($1, 'perp', $2, 'USDT', $3, 0.000000000000000001, 5, $4)
            on conflict (symbol) do update set max_leverage = excluded.max_leverage
            """,
            instrument,
            base,
            Decimal(str(mult)),
            lev,
        )


_db_pool = None
_paper_provider = None


def bind_db(pool, paper_provider=None):
    global _db_pool, _paper_provider
    _db_pool = pool
    if paper_provider is not None:
        _paper_provider = paper_provider


def get_cached_payload() -> dict[str, Any] | None:
    return _cache.get("payload")


async def get_markets(force: bool = False) -> dict[str, Any]:
    stale = time.time() - _cache["updated_at"] > _REFRESH_SEC
    if force or _cache["payload"] is None or stale:
        try:
            return await refresh()
        except Exception:
            log.exception("MEXC refresh failed")
            if _cache["payload"]:
                return _cache["payload"]
            raise
    return _cache["payload"]


async def mexc_loop(pool=None, paper_provider=None):
    bind_db(pool or _db_pool, paper_provider or _paper_provider)
    while True:
        try:
            payload = await refresh()
            if _db_pool:
                await sync_instruments_to_db(_db_pool, payload)
                if _paper_provider:
                    await _paper_provider.load_instruments()
        except Exception:
            log.exception("MEXC background refresh")
        await asyncio.sleep(_REFRESH_SEC)


def _parse_levels(raw, side: str, limit: int = 12) -> list[dict]:
    out: list[dict] = []
    if not raw:
        return out
    for row in raw[:limit]:
        try:
            price = float(row[0])
            size = float(row[1])
        except (TypeError, ValueError, IndexError):
            continue
        if price > 0 and size > 0:
            out.append({"price": price, "size": size, "side": side})
    return out


def _depth_size_coin(contract_base: str, raw_size: float) -> float:
    """MEXC futures depth volume — контракты → монеты (contractSize из detail)."""
    key = contract_base
    cs = _contract_size_by_base.get(key) or _contract_size_by_base.get(key[4:] if key.startswith("1000") else key)
    if not cs or cs <= 0:
        cs = 0.0001 if contract_base in ("BTC", "1000BTC") else 0.01 if contract_base == "ETH" else 1.0
    return raw_size * cs


async def get_depth(kind: str, base: str, contract_base: str, limit: int = 12) -> dict:
    aiohttp = __import__("aiohttp")
    limit = max(5, min(limit, 50))
    async with aiohttp.ClientSession(headers={"User-Agent": "WhaleUnion/1.0"}) as session:
        if kind == "futures":
            sym = f"{contract_base}_USDT"
            raw = await _fetch_json(session, f"https://contract.mexc.com/api/v1/contract/depth/{sym}")
            if not isinstance(raw, dict) or not raw.get("success"):
                raise RuntimeError("depth unavailable")
            data = raw.get("data") or {}
            asks = _parse_levels(data.get("asks"), "ask", limit)
            bids = _parse_levels(data.get("bids"), "bid", limit)
            for side in (asks, bids):
                kept: list[dict] = []
                for row in side:
                    row["size"] = _depth_size_coin(contract_base, row["size"])
                    if row["size"] > 1e-12:
                        kept.append(row)
                side[:] = kept
        else:
            sym = f"{base}USDT"
            raw = await _fetch_json(session, f"https://api.mexc.com/api/v3/depth?symbol={sym}&limit={limit}")
            asks = _parse_levels(raw.get("asks"), "ask", limit)
            bids = _parse_levels(raw.get("bids"), "bid", limit)
    return {"symbol": sym, "asks": asks, "bids": bids, "source": "MEXC"}


# Native MEXC contract kline intervals only:
# Min1, Min5, Min15, Min30, Min60, Hour4, Hour8, Day1, Week1, Month1
_KLINE_TF_FUTURES = {
    "1m": "Min1",
    "5m": "Min5",
    "15m": "Min15",
    "30m": "Min30",
    "1h": "Min60",
    "4h": "Hour4",
    "8h": "Hour8",
    "1d": "Day1",
    "1w": "Week1",
}
# Native MEXC spot klines: 1m, 5m, 15m, 30m, 60m, 4h, 8h, 1d, 1M, 1W
_KLINE_TF_SPOT = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1h": "60m",
    "4h": "4h",
    "8h": "8h",
    "1d": "1d",
    "1w": "1W",
}
_KLINE_MS = {
    "1m": 60_000,
    "3m": 180_000,
    "5m": 300_000,
    "15m": 900_000,
    "30m": 1_800_000,
    "1h": 3_600_000,
    "2h": 7_200_000,
    "4h": 14_400_000,
    "6h": 21_600_000,
    "8h": 28_800_000,
    "12h": 43_200_000,
    "1d": 86_400_000,
    "1w": 604_800_000,
}
# TFs MEXC does not serve natively → fetch this native TF, then resample.
_KLINE_AGG_FROM = {
    "3m": "1m",
    "2h": "1h",
    "6h": "1h",
    "12h": "4h",
}

_contract_size_by_base: dict[str, float] = {}


def _candles_from_futures_kline(data: dict, mult: float = 1.0) -> list[dict]:
    times = data.get("time") or []
    opens = data.get("open") or []
    highs = data.get("high") or []
    lows = data.get("low") or []
    closes = data.get("close") or []
    vols = data.get("vol") or data.get("amount") or []
    n = min(len(times), len(opens), len(highs), len(lows), len(closes))
    out: list[dict] = []
    for i in range(n):
        try:
            t = int(times[i])
            o, h, l, c = float(opens[i]), float(highs[i]), float(lows[i]), float(closes[i])
            v = float(vols[i]) if i < len(vols) else 0.0
        except (TypeError, ValueError):
            continue
        if t < 1e12:
            t *= 1000
        out.append({"t": t, "o": o * mult, "h": h * mult, "l": l * mult, "c": c * mult, "v": v})
    out.sort(key=lambda x: x["t"])
    return out


def _candles_from_spot_kline(rows: list, mult: float = 1.0) -> list[dict]:
    out: list[dict] = []
    for row in rows or []:
        if not isinstance(row, (list, tuple)) or len(row) < 6:
            continue
        try:
            t = int(row[0])
            o, h, l, c = float(row[1]), float(row[2]), float(row[3]), float(row[4])
            v = float(row[5])
        except (TypeError, ValueError):
            continue
        out.append({"t": t, "o": o * mult, "h": h * mult, "l": l * mult, "c": c * mult, "v": v})
    out.sort(key=lambda x: x["t"])
    return out


def _aggregate_candles(candles: list[dict], bucket_ms: int) -> list[dict]:
    if not candles or bucket_ms <= 0:
        return candles
    buckets: dict[int, dict] = {}
    order: list[int] = []
    for c in candles:
        try:
            t = int(c["t"])
            o, h, l, cl = float(c["o"]), float(c["h"]), float(c["l"]), float(c["c"])
            v = float(c.get("v") or 0.0)
        except (TypeError, ValueError, KeyError):
            continue
        bucket = (t // bucket_ms) * bucket_ms
        prev = buckets.get(bucket)
        if prev is None:
            buckets[bucket] = {"t": bucket, "o": o, "h": h, "l": l, "c": cl, "v": v}
            order.append(bucket)
        else:
            prev["h"] = max(prev["h"], h)
            prev["l"] = min(prev["l"], l)
            prev["c"] = cl
            prev["v"] = float(prev.get("v") or 0.0) + v
    return [buckets[k] for k in order]


def _resolve_kline_interval(kind: str, interval: str) -> tuple[str, str | None]:
    """Native TF to fetch, and optional TF to resample into."""
    native = _KLINE_TF_FUTURES if kind == "futures" else _KLINE_TF_SPOT
    if interval in native:
        return interval, None
    src = _KLINE_AGG_FROM.get(interval)
    if src and src in native:
        return src, interval
    return "15m", None


async def get_klines(
    kind: str,
    base: str,
    contract_base: str,
    interval: str,
    limit: int = 120,
    mult: float = 1.0,
    *,
    end_ms: int | None = None,
    start_ms: int | None = None,
) -> dict:
    aiohttp = __import__("aiohttp")
    limit = max(20, min(int(limit), 1000))
    m = float(mult) if mult and mult > 0 else 1.0
    fetch_iv, agg_to = _resolve_kline_interval(kind, interval)
    fetch_limit = limit
    if agg_to:
        src_ms = _KLINE_MS.get(fetch_iv) or 60_000
        dst_ms = _KLINE_MS.get(agg_to) or src_ms
        ratio = max(1, int(dst_ms // src_ms))
        fetch_limit = min(1000, max(limit * ratio, 20))
    async with aiohttp.ClientSession(headers={"User-Agent": "WhaleUnion/1.0"}) as session:
        if kind == "futures":
            sym = f"{contract_base}_USDT"
            mexc_iv = _KLINE_TF_FUTURES.get(fetch_iv, "Min15")
            url = f"https://contract.mexc.com/api/v1/contract/kline/{sym}?interval={mexc_iv}"
            if end_ms is not None:
                url += f"&end={int(end_ms // 1000)}"
            elif start_ms is not None:
                url += f"&start={int(start_ms // 1000)}"
            raw = await _fetch_json(session, url)
            if not isinstance(raw, dict) or not raw.get("success"):
                raise RuntimeError("kline unavailable")
            candles = _candles_from_futures_kline(raw.get("data") or {}, m)
        else:
            sym = f"{base}USDT"
            spot_iv = _KLINE_TF_SPOT.get(fetch_iv, "15m")
            url = f"https://api.mexc.com/api/v3/klines?symbol={sym}&interval={spot_iv}&limit={fetch_limit}"
            if end_ms is not None:
                url += f"&endTime={int(end_ms - 1)}"
            if start_ms is not None:
                url += f"&startTime={int(start_ms)}"
            rows = await _fetch_json(session, url)
            candles = _candles_from_spot_kline(rows if isinstance(rows, list) else [], m)
        if end_ms is not None:
            candles = [c for c in candles if c["t"] < end_ms]
        if agg_to:
            candles = _aggregate_candles(candles, _KLINE_MS.get(agg_to) or 0)
        if len(candles) > limit:
            candles = candles[-limit:]
    return {
        "symbol": sym,
        "interval": interval,
        "candles": candles,
        "source": "MEXC",
        "serverTime": int(time.time() * 1000),
    }


async def get_trades(kind: str, base: str, contract_base: str, limit: int = 20) -> dict:
    aiohttp = __import__("aiohttp")
    limit = max(5, min(limit, 50))
    async with aiohttp.ClientSession(headers={"User-Agent": "WhaleUnion/1.0"}) as session:
        if kind == "futures":
            sym = f"{contract_base}_USDT"
            raw = await _fetch_json(session, f"https://contract.mexc.com/api/v1/contract/deals/{sym}")
            if not isinstance(raw, dict) or not raw.get("success"):
                raise RuntimeError("trades unavailable")
            rows = raw.get("data") or []
            items = []
            for row in rows[:limit]:
                try:
                    price = float(row.get("p"))
                    qty = float(row.get("v"))
                    side = "buy" if int(row.get("T") or 0) == 1 else "sell"
                except (TypeError, ValueError):
                    continue
                ts = row.get("t") or row.get("T") or row.get("time")
                try:
                    ts_ms = int(float(ts))
                    if ts_ms < 1e12:
                        ts_ms *= 1000
                except (TypeError, ValueError):
                    ts_ms = int(time.time() * 1000)
                coin_qty = _depth_size_coin(contract_base, qty)
                items.append({"price": price, "qty": coin_qty, "side": side, "ts": ts_ms})
        else:
            sym = f"{base}USDT"
            rows = await _fetch_json(session, f"https://api.mexc.com/api/v3/trades?symbol={sym}&limit={limit}")
            items = []
            for row in rows[:limit] if isinstance(rows, list) else []:
                try:
                    price = float(row.get("price"))
                    qty = float(row.get("qty"))
                    side = "buy" if row.get("isBuyerMaker") is False else "sell"
                except (TypeError, ValueError):
                    continue
                ts = row.get("time") or row.get("T")
                try:
                    ts_ms = int(ts)
                    if ts_ms < 1e12:
                        ts_ms *= 1000
                except (TypeError, ValueError):
                    ts_ms = int(time.time() * 1000)
                items.append({"price": price, "qty": qty, "side": side, "ts": ts_ms})
    return {"symbol": sym, "items": items, "source": "MEXC"}
