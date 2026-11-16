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
    paper = await _paper_provider()
    if not paper:
        return Decimal("0")
    try:
        account_id = await paper.ensure_account(int(telegram_id), None, None)
        snapshot = await paper.state(account_id)
        balances = snapshot.get("balances") or {}
        return Decimal(str((balances.get("USDT") or {}).get("available") or "0"))
    except Exception:
        log.exception("paper_sync: не удалось прочитать баланс tg=%s", telegram_id)
        return Decimal("0")
