from decimal import Decimal

from wu_api.triggers import check_trigger


def test_long_tp_hits_on_spike_mark():
    mark = Decimal("99000")
    liq = Decimal("70000")
    tp = Decimal("85000")
    sl = None
    liq_mark = Decimal("80100")
    hit = check_trigger("long", mark, liq, tp, sl, liq_mark=liq_mark)
    assert hit == ("tp", tp)


def test_long_liq_not_on_spike_only():
    mark = Decimal("99000")
    liq = Decimal("90000")
    tp = None
    sl = None
    liq_mark = Decimal("95000")
    hit = check_trigger("long", mark, liq, tp, sl, liq_mark=liq_mark)
    assert hit is None
