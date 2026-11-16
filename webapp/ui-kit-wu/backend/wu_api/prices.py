import math
import time
from decimal import Decimal

DEMO_QUOTES = {
    "BTC": 62180.4, "ETH": 2455.6, "SOL": 143.18, "BNB": 570.2, "XRP": 0.5342, "DOGE": 0.10842,
    "ADA": 0.3521, "AVAX": 26.41, "LINK": 11.24, "DOT": 4.352, "TON": 5.214, "LTC": 66.82,
    "SUI": 1.842, "APT": 8.61, "NEAR": 4.905, "SHIB": 0.00001724, "PEPE": 0.00000941, "WIF": 1.921,
    "BONK": 0.00002052, "FLOKI": 0.0001318, "BOME": 0.007132, "POPCAT": 0.9214, "MEW": 0.006421,
    "TURBO": 0.005812,
}
STABLES = {"USDT", "USDC"}
SPIKES = {}

def _hash_string(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h

def active_spike(asset, now_ms=None):
    spike = SPIKES.get(asset)
    if not spike:
        return None
    now = time.time() * 1000 if now_ms is None else now_ms
    if now > spike["until"]:
        SPIKES.pop(asset, None)
        return None
    return spike

def set_spike(asset, price, duration_ms=700, from_price=None):
    now = time.time() * 1000
    duration_ms = int(max(500, min(duration_ms, 120_000)))
    fp = float(from_price) if from_price is not None else None
    spike = {
        "asset": asset,
        "to": float(price),
        "fromPrice": fp,
        "startedAt": int(now),
        "until": int(now + duration_ms),
        "durationMs": duration_ms,
    }
    SPIKES[asset] = spike
    return spike

def market_price_float(asset, now_ms=None):
    """Рыночная цена без учёта пролива."""
    if asset in STABLES:
        return 1.0
    try:
        from . import mexc

        live = mexc.futures_mark_price(asset)
        if live is not None and live > 0:
            return live
        live = mexc.spot_price(asset)
        if live is not None and live > 0:
            return live
    except Exception:
        pass
    base = DEMO_QUOTES.get(asset)
    if base is None:
        return None
    phase = (_hash_string(asset) % 1000) / 1000
    t = (time.time() * 1000 if now_ms is None else now_ms) / 1000
    wave = 0.0045 * math.sin(2 * math.pi * (t / 97 + phase)) + 0.0025 * math.sin(2 * math.pi * (t / 23 + phase * 3))
    return base * (1 + wave)

def unit_price_float(asset, now_ms=None):
    if asset in STABLES:
        return 1.0
    sp = active_spike(asset, now_ms)
    if sp is not None:
        return float(sp["to"])
    return market_price_float(asset, now_ms)

def unit_price(asset, now_ms=None):
    p = unit_price_float(asset, now_ms)
    return None if p is None else Decimal(f"{p:.10g}")

def instrument_price(base, contract_size, now_ms=None):
    p = unit_price(base, now_ms)
    return None if p is None else p * contract_size


def market_instrument_price(base, contract_size, now_ms=None):
    """Mark для TP/SL/ликвидации — только рынок, без пролива."""
    p = market_price_float(base, now_ms)
    if p is None:
        return None
    return Decimal(f"{p:.10g}") * contract_size
