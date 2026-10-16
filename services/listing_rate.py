"""Ставки WhaleList (% в месяц) — те же пороги, что на фронте."""
from __future__ import annotations

from decimal import Decimal

STEPS = (
    (Decimal("500"), Decimal("1")),
    (Decimal("2000"), Decimal("2")),
    (Decimal("5000"), Decimal("5")),
    (Decimal("10000"), Decimal("7.5")),
)


def monthly_rate(balance: Decimal) -> Decimal:
    value = balance if balance > 0 else Decimal("0")
    if value < Decimal("500"):
        return Decimal("0")
    if value < Decimal("10000"):
        chosen = Decimal("0")
        for threshold, rate in STEPS:
            if value >= threshold:
                chosen = rate
        return chosen
    extra = (value - Decimal("10000")) // Decimal("5000")
    return Decimal("7.5") + extra
