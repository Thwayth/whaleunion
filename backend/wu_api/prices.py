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
    return float(spike["to"])

def set_spike(asset, price, seconds=8):
    now = time.time() * 1000
    spike = {"asset": asset, "to": price, "until": now + max(3, seconds) * 1000, "seconds": seconds}
    SPIKES[asset] = spike
    return spike

def unit_price_float(asset, now_ms=None):
    if asset in STABLES:
        return 1.0
    spiked = active_spike(asset, now_ms)
    if spiked is not None:
        return spiked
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

def unit_price(asset, now_ms=None):
    p = unit_price_float(asset, now_ms)
    return None if p is None else Decimal(f"{p:.10g}")

def instrument_price(base, contract_size, now_ms=None):
    p = unit_price(base, now_ms)
    return None if p is None else p * contract_size
