"""
Серверный ценовой оракул (интерфейс MarketData из ARCHITECTURE.md).

Phase 1: детерминированная демо-формула, побитно совпадающая с webapp/src/data/markets.js
(unitPrice), чтобы цифры на экране и в исполнении совпадали.
Phase 2: заменить реализацию на индекс из реальных котировок — интерфейс не меняется.

Клиент цену НЕ передаёт: исполнение всегда по цене оракула на момент запроса.
"""
import math
import time
from decimal import Decimal

DEMO_QUOTES: dict[str, float] = {
    "BTC": 62180.4, "ETH": 2455.6, "SOL": 143.18, "BNB": 570.2, "XRP": 0.5342, "DOGE": 0.10842,
    "ADA": 0.3521, "AVAX": 26.41, "LINK": 11.24, "DOT": 4.352, "TON": 5.214, "LTC": 66.82,
    "SUI": 1.842, "APT": 8.61, "NEAR": 4.905, "SHIB": 0.00001724, "PEPE": 0.00000941, "WIF": 1.921,
    "BONK": 0.00002052, "FLOKI": 0.0001318, "BOME": 0.007132, "POPCAT": 0.9214, "MEW": 0.006421,
    "TURBO": 0.005812,
}
STABLES = {"USDT", "USDC"}


def _hash_string(s: str) -> int:
    """FNV-1a 32-bit — как hashString() во фронтенде."""
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def unit_price_float(asset: str, now_ms: float | None = None) -> float | None:
    if asset in STABLES:
        return 1.0
    base = DEMO_QUOTES.get(asset)
    if base is None:
        return None
    phase = (_hash_string(asset) % 1000) / 1000
    t = (time.time() * 1000 if now_ms is None else now_ms) / 1000
    wave = 0.0045 * math.sin(2 * math.pi * (t / 97 + phase)) + 0.0025 * math.sin(2 * math.pi * (t / 23 + phase * 3))
    return base * (1 + wave)


def unit_price(asset: str, now_ms: float | None = None) -> Decimal | None:
    """Цена 1 единицы актива в USDT как Decimal (10 значащих цифр)."""
    p = unit_price_float(asset, now_ms)
    return None if p is None else Decimal(f"{p:.10g}")


def instrument_price(base: str, contract_size: Decimal, now_ms: float | None = None) -> Decimal | None:
    """Цена инструмента: для фьючерса — цена контракта (с учётом 1000x)."""
    p = unit_price(base, now_ms)
    return None if p is None else p * contract_size
