"""
Слой «биржи». Сейчас это заглушка поверх SQLite с демо-данными.

Именно этот модуль позже заменяется реальным клиентом Binance Futures / Bybit
(ccxt, python-binance, pybit) — хендлеры трогать не придётся, они
работают только через функции ниже.
"""
import random

from database import Balance, db


async def fetch_balance(user_id: int) -> Balance:
    """
    Получить актуальный баланс пользователя.

    Заглушка: если WhaleUnion запущен — немного «шевелим» нереализованный PNL,
    чтобы кнопка «Обновить баланс» визуально что-то делала.
    TODO: заменить на запрос /fapi/v2/account (Binance) или /v5/account/wallet-balance (Bybit).
    """
    b = await db.get_balance(user_id)

    if b.bot_running and b.in_position > 0:
        # Имитация движения рынка: ±2% от маржи в позиции
        b.unrealized_pnl = round(b.in_position * random.uniform(-0.02, 0.02), 2)
        wallet = b.available + b.in_position
        b.total = round(wallet + b.unrealized_pnl, 2)
        await db.save_balance(user_id, b)

    return b


async def start_trading(user_id: int) -> Balance:
    """
    Запуск WhaleUnion для пользователя.

    Заглушка: помечаем бота запущенным и «открываем» демо-позицию на 20% баланса.
    TODO: здесь будет запуск выбранной стратегии (воркер/таск с реальными ордерами).
    """
    await db.set_bot_running(user_id, True)
    b = await db.get_balance(user_id)

    if b.in_position == 0 and b.available > 0:
        margin = round(b.available * 0.2, 2)
        b.in_position = margin
        b.available = round(b.available - margin, 2)
        await db.save_balance(user_id, b)

    return await fetch_balance(user_id)


async def stop_trading(user_id: int) -> Balance:
    """
    Остановка WhaleUnion: «закрываем» демо-позицию и фиксируем PNL.
    TODO: закрыть реальные позиции / отменить ордера.
    """
    b = await db.get_balance(user_id)
    if b.in_position > 0:
        b.realized_pnl = round(b.realized_pnl + b.unrealized_pnl, 2)
        b.available = round(b.available + b.in_position + b.unrealized_pnl, 2)
        b.in_position = 0.0
        b.unrealized_pnl = 0.0
        b.total = b.available
        await db.save_balance(user_id, b)
    await db.set_bot_running(user_id, False)
    b.bot_running = False
    return b
