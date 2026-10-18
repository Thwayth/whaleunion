"""Sanity checks for linear USDT-margined perp uPnL (no double leverage)."""


def pnl_long(entry: float, mark: float, qty: float) -> float:
    return (mark - entry) * qty


def pnl_short(entry: float, mark: float, qty: float) -> float:
    return (entry - mark) * qty


def roe_on_margin(pnl: float, margin: float) -> float:
    return (pnl / margin) * 100 if margin > 0 else 0.0


def test_long_one_percent_move_10x_margin():
    entry = 100.0
    mark = 101.0
    margin = 10.0
    leverage = 10
    qty = (margin * leverage) / entry
    pnl = pnl_long(entry, mark, qty)
    assert abs(pnl - 1.0) < 1e-9
    assert abs(roe_on_margin(pnl, margin) - 10.0) < 1e-6


def test_short_one_percent_move():
    entry = 100.0
    mark = 99.0
    margin = 10.0
    leverage = 10
    qty = (margin * leverage) / entry
    pnl = pnl_short(entry, mark, qty)
    assert abs(pnl - 1.0) < 1e-9
