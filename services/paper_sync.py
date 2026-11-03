"""Зачисление USDT на торговый счёт (ledger paper) — единый баланс для UI и торговли."""
from __future__ import annotations

import logging
from decimal import Decimal

log = logging.getLogger("paper_sync")

_paper = None
_pool = None


async def _paper_provider():
    global _paper, _pool
    if _paper is not None:
        return _paper
    try:
        from wu_api.config import settings
        from wu_api.core import PaperExecutionProvider
        from wu_api.db import create_pool
    except ImportError:
        return None
    if not settings.database_url:
        return None
    _pool = await create_pool(settings.database_url)
    _paper = PaperExecutionProvider(_pool)
    await _paper.load_instruments()
    return _paper


async def credit_usdt(telegram_id: int, amount: Decimal, idempotency_key: str) -> bool:
    """Идемпотентное зачисление на paper-счёт пользователя."""
    if amount <= 0:
        return False
    paper = await _paper_provider()
    if not paper:
        log.warning("paper_sync: нет провайдера, пропуск %s USDT tg=%s", amount, telegram_id)
        return False
    try:
        account_id = await paper.ensure_account(int(telegram_id), None, None)
        await paper.add_funds(account_id, idempotency_key, "USDT", amount)
        return True
    except Exception:
        log.exception("paper_sync: не удалось зачислить %s USDT tg=%s", amount, telegram_id)
        return False


async def debit_usdt(telegram_id: int, amount: Decimal, idempotency_key: str) -> bool:
    if amount <= 0:
        return False
    paper = await _paper_provider()
    if not paper:
        log.warning("paper_sync: нет провайдера для списания %s USDT tg=%s", amount, telegram_id)
        return False
    try:
        account_id = await paper.ensure_account(int(telegram_id), None, None)
        await paper.remove_funds(account_id, idempotency_key, "USDT", amount)
        return True
    except Exception:
        log.exception("paper_sync: не удалось списать %s USDT tg=%s", amount, telegram_id)
        return False


async def paper_usdt_balance(telegram_id: int) -> Decimal:
    holdings = await spot_holdings(telegram_id)
    return holdings.get("USDT", Decimal("0"))


async def ensure_paper_account(telegram_id: int, username: str | None = None, first_name: str | None = None) -> None:
    paper = await _paper_provider()
    if not paper:
        return
    try:
        await paper.ensure_account(int(telegram_id), username, first_name)
    except Exception:
        log.exception("paper_sync: не удалось создать счёт tg=%s", telegram_id)


async def spot_holdings(telegram_id: int) -> dict[str, Decimal]:
    """Доступные спотовые балансы внутреннего счёта (asset → amount)."""
    paper = await _paper_provider()
    if not paper:
        return {}
    try:
        account_id = await paper.ensure_account(int(telegram_id), None, None)
        snapshot = await paper.state(account_id)
        balances = snapshot.get("balances") or {}
        out: dict[str, Decimal] = {}
        for asset, info in balances.items():
            if not isinstance(info, dict):
                continue
            amt = Decimal(str(info.get("available") or "0"))
            if amt > 0:
                out[str(asset)] = amt
        return out
    except Exception:
        log.exception("paper_sync: не удалось прочитать спот tg=%s", telegram_id)
        return {}
