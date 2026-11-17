"""Пул пар для торгового бота — только whitelist крипто из терминала."""
from __future__ import annotations

import random
import re
import time

MAJOR_BASES = frozenset({
    "BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT",
    "TON", "LTC", "SUI", "APT", "NEAR", "TRX", "WLD", "TAO", "XLM", "INJ",
    "ATOM", "FIL", "ICP", "UNI", "AAVE", "OP", "ARB", "SEI", "TIA", "ENA",
    "PENDLE", "JUP", "W", "ONDO", "FET", "RENDER", "GRT", "IMX", "STX", "RUNE",
})

# Мемы, которые реально есть в терминале (не весь список MEXC).
MEME_BASES = frozenset({
    "SHIB", "PEPE", "WIF", "BONK", "FLOKI", "BOME", "POPCAT", "MEW", "TURBO",
    "TRUMP", "PENGU", "FARTCOIN", "MOODENG", "GOAT", "PNUT", "NOT", "DOGS", "NEIRO",
    "BABYDOGE", "MYRO", "BRETT", "MEME", "ORDI", "CATI", "HMSTR", "ACT", "ELON",
    "SAMO", "WEN", "PNUT", "MOG", "TOSHI", "DEGEN", "PONKE", "GIGA", "FWOG",
})

BOT_POOL_BASES = MAJOR_BASES | MEME_BASES

_JUNK_SUBSTR = ("STOCK", "SHARE", "ETF", "NASDAQ", "AMEX", "INDEX", "BOND")
_BASE_RE = re.compile(r"^[A-Z][A-Z0-9]{1,14}$")

LEVERAGES = (5, 10, 20, 25)
SETUP_SOURCE = "Котировки WhaleUnion · 24ч"


def is_allowed_futures_base(base: str) -> bool:
    b = (base or "").upper().strip()
    if b.startswith("1000") and len(b) > 4:
        b = b[4:]
    if not b or not _BASE_RE.fullmatch(b):
        return False
    if any(j in b for j in _JUNK_SUBSTR):
        return False
    return b in BOT_POOL_BASES


def paper_usdt_available(snapshot: dict | None) -> float:
    if not isinstance(snapshot, dict):
        return 0.0
    balances = snapshot.get("balances") or {}
    row = balances.get("USDT")
    if isinstance(row, dict):
        try:
            return max(0.0, float(row.get("available") or 0))
        except (TypeError, ValueError):
            return 0.0
    # legacy / fallback
    holdings = snapshot.get("holdings") or {}
    try:
        return max(0.0, float(holdings.get("USDT") or 0))
    except (TypeError, ValueError):
        return 0.0


def paper_usdt_ledger_total(snapshot: dict | None) -> float:
    """USDT на paper-счёте (available + locked + margin)."""
    if not isinstance(snapshot, dict):
        return 0.0
    balances = snapshot.get("balances") or {}
    row = balances.get("USDT")
    if isinstance(row, dict):
        try:
            total = 0.0
            for key in ("available", "locked", "margin"):
                total += float(row.get(key) or 0)
            return max(0.0, total)
        except (TypeError, ValueError):
            return paper_usdt_available(snapshot)
    return paper_usdt_available(snapshot)


def paper_equity(snapshot: dict | None) -> float:
    """Equity = USDT на счёте + нереализованный PnL открытых позиций (FUNCTIONS §1.3)."""
    from .prices import unit_price_float

    if not isinstance(snapshot, dict):
        return 0.0
    usdt = paper_usdt_ledger_total(snapshot)
    unrealized = 0.0
    for pos in snapshot.get("positions") or []:
        if not isinstance(pos, dict):
            continue
        base = (pos.get("base") or "").strip().upper()
        side = (pos.get("side") or "").strip().lower()
        try:
            entry = float(pos.get("entry") or 0)
            qty = float(pos.get("qty") or 0)
            contract = float(pos.get("contractSize") or 1)
        except (TypeError, ValueError):
            continue
        if not base or entry <= 0 or qty <= 0 or side not in ("long", "short"):
            continue
        mark = unit_price_float(base)
        if not mark or mark <= 0:
            continue
        mark_px = mark * contract
        direction = 1.0 if side == "long" else -1.0
        unrealized += (mark_px - entry) * qty * direction
    return max(0.0, usdt + unrealized)


def _normalize_row(p: dict, kind_label: str) -> dict | None:
    try:
        price = float(p.get("price") or 0)
        change = float(p.get("change") or 0)
        quote_volume = float(p.get("quoteVolume") or 0)
    except (TypeError, ValueError):
        return None
    base = p.get("base") or p.get("contractBase") or ""
    if str(base).startswith("1000") and len(str(base)) > 4:
        base = str(base)[4:]
    if not is_allowed_futures_base(str(base)):
        return None
    if price <= 0:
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
    seen: set[str] = set()
    out: list[dict] = []
    for row in sorted(pool, key=lambda r: -r["quoteVolume"]):
        if row["base"] in seen:
            continue
        seen.add(row["base"])
        out.append(row)
    return out


def _round2(v: float) -> float:
    return round(v + 1e-9, 2)


def bot_margin(free_usdt: float, salt: float) -> float:
    free = max(0.0, float(free_usdt))
    if free <= 0:
        return 5.0
    frac = 0.02 + (salt % 1.0) * 0.06
    cap = free * 0.1
    floor = 5.0 if free < 500 else min(250.0, free * 0.005)
    margin = min(max(free * frac, floor), cap, free)
    return _round2(max(5.0, margin))


def generate_setups(free_usdt: float, pool: list[dict], *, seed: int | None = None) -> list[dict]:
    if not pool:
        return []
    rng = random.Random(seed if seed is not None else int(time.time() // 300))
    count = min(len(pool), 3 + rng.randint(0, 2))
    scratch = pool[:]
    rng.shuffle(scratch)
    setups: list[dict] = []
    ts = int(time.time() * 1000)

    while len(setups) < count and scratch:
        row = scratch.pop(rng.randrange(len(scratch)))
        side = "SHORT" if row["change"] >= 0 else "LONG"
        leverage = rng.choice(LEVERAGES)
        minutes = 20 + rng.randint(0, 39)
        salt = rng.random()
        margin = bot_margin(free_usdt, salt)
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
