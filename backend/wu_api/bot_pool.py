"""Пул пар для торгового бота — только крипто, без акций и мусорных тикеров MEXC."""
from __future__ import annotations

import random
import re
import time
from decimal import Decimal

MAJOR_BASES = frozenset({
    "BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT",
    "TON", "LTC", "SUI", "APT", "NEAR", "TRX", "WLD", "TAO", "XLM", "INJ",
    "ATOM", "FIL", "ICP", "UNI", "AAVE", "OP", "ARB", "SEI", "TIA", "ENA",
    "PENDLE", "JUP", "W", "ONDO", "FET", "RENDER", "GRT", "IMX", "STX", "RUNE",
})

_JUNK_SUBSTR = ("STOCK", "SHARE", "ETF", "NASDAQ", "AMEX", "INDEX", "BOND")
_BASE_RE = re.compile(r"^[A-Z][A-Z0-9]{1,14}$")

LEVERAGES = (5, 10, 20, 25)
SETUP_SOURCE = "Котировки WhaleUnion · 24ч"


def is_allowed_futures_base(base: str) -> bool:
    b = (base or "").upper().strip()
    if not b or not _BASE_RE.fullmatch(b):
        return False
    if any(j in b for j in _JUNK_SUBSTR):
        return False
    if b in MAJOR_BASES:
        return True
    # мемы: короткий тикер без цифрового мусора в начале
    if b.isdigit():
        return False
    return True


def _normalize_row(p: dict, kind_label: str) -> dict | None:
    try:
        price = float(p.get("price") or 0)
        change = float(p.get("change") or 0)
        quote_volume = float(p.get("quoteVolume") or 0)
    except (TypeError, ValueError):
        return None
    base = p.get("base") or p.get("contractBase") or ""
    if base.startswith("1000") and len(base) > 4:
        base = base[4:]
    if not is_allowed_futures_base(str(base)):
        return None
    if price <= 0 or quote_volume <= 0:
        return None
    symbol = str(p.get("symbol") or f"{p.get('contractBase', base)}USDT")
    return {
        "symbol": symbol,
        "base": str(base),
        "price": price,
        "change": change,
        "quoteVolume": quote_volume,
        "kind": kind_label,
    }


def market_pool_from_payload(payload: dict | None) -> list[dict]:
    if not payload:
        return []
    fut = payload.get("futures") or {}
    meme_keys = {p.get("key") for p in fut.get("meme") or []}
    pool: list[dict] = []
    for p in (fut.get("major") or []) + (fut.get("meme") or []):
        kind = "мем" if p.get("key") in meme_keys else "фундамент"
        row = _normalize_row(p, kind)
        if row:
            pool.append(row)
    # dedupe by base
    seen: set[str] = set()
    out: list[dict] = []
    for row in pool:
        if row["base"] in seen:
            continue
        seen.add(row["base"])
        out.append(row)
    return out


def _round2(v: float) -> float:
    return round(v + 1e-9, 2)


def generate_setups(free_usdt: float, pool: list[dict], *, seed: int | None = None) -> list[dict]:
    if not pool:
        return []
    rng = random.Random(seed if seed is not None else int(time.time() // 300))
    count = min(len(pool), 3 + rng.randint(0, 2))
    scratch = pool[:]
    rng.shuffle(scratch)
    setups: list[dict] = []
    free = max(0.0, float(free_usdt))
    ts = int(time.time() * 1000)

    while len(setups) < count and scratch:
        row = scratch.pop(rng.randrange(len(scratch)))
        side = "SHORT" if row["change"] >= 0 else "LONG"
        leverage = rng.choice(LEVERAGES)
        minutes = 20 + rng.randint(0, 39)
        frac = 0.02 + rng.random() * 0.06
        margin = _round2(min(max(free * frac, 5), free * 0.1 if free > 0 else 25))
        if free > 0 and margin > free:
            margin = _round2(max(5, min(free, margin)))
        if free > 0 and margin < 5:
            continue
        if free <= 0:
            margin = 5.0
        tp_pct = _round2(0.2 + rng.random() * 0.3)
        sl_pct = _round2(tp_pct * 0.6)
        sid = f"{row['symbol']}-{ts}-{len(setups)}"
        setups.append(
            {
                "id": sid,
                "symbol": row["symbol"],
                "kind": row["kind"],
                "price": row["price"],
                "change": row["change"],
                "volume": row["quoteVolume"],
                "source": SETUP_SOURCE,
                "side": side,
                "leverage": leverage,
                "minutes": minutes,
                "margin": margin,
                "tpPct": tp_pct,
                "slPct": sl_pct,
            }
        )
    return setups
