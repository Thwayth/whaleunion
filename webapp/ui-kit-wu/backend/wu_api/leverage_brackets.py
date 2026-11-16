"""Ступени риска: notional USDT → max leverage (как на клиенте)."""

from __future__ import annotations

BRACKETS = [
    (50_000, 125),
    (600_000, 100),
    (3_000_000, 50),
    (12_000_000, 20),
    (float("inf"), 10),
]


def max_leverage_for_notional(notional_usdt: float) -> int:
    n = float(notional_usdt or 0)
    for cap, lev in BRACKETS:
        if n <= cap:
            return lev
    return 10


def assert_leverage_for_margin(leverage: int, margin, mark_price: float | None) -> None:
    """margin × leverage ≈ notional; mark опционален для оценки."""
    m = float(margin)
    if not (m > 0 and leverage > 0):
        return
    notional = m * leverage
    max_lev = max_leverage_for_notional(notional)
    if leverage > max_lev:
        from fastapi import HTTPException

        raise HTTPException(
            400,
            f"Для позиции ~{notional:,.0f} USDT максимум {max_lev}×",
        )
