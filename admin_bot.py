"""Отдельный бот учёта пользователей.

Запуск: ADMIN_BOT_TOKEN=... DATABASE_URL=... python admin_bot.py
Команды только для ADMIN_ID: /users и /user <telegram_id>
"""
import asyncio
import logging
import os

from aiogram import Bot, Dispatcher, F, Router
from aiogram.filters import Command
from aiogram.types import Message

from database import db
from services import wallet as wallet_service

log = logging.getLogger("admin_bot")
router = Router()
ADMIN_ID = int(os.getenv("ADMIN_ID", "0") or "0")
router.message.filter(F.from_user.id == ADMIN_ID)


async def users_text(limit: int = 50) -> str:
    pool = await wallet_service.pool()
    rows = await pool.fetch("""
        select u.telegram_id, u.username, u.first_name,
               coalesce((
                 select sum(la.balance) from wu.ledger_accounts la
                 join wu.accounts a on a.id = la.account_id
                 where a.user_id = u.id and a.book = 'paper' and la.asset = 'USDT' and la.kind = 'available'
               ), 0) as usdt,
               o.listing_rate
        from wu.users u
        left join wu.admin_overrides o on o.telegram_id = u.telegram_id
        order by u.last_seen_at desc nulls last
        limit $1
    """, limit)
    if not rows:
        return "Пользователей пока нет"
    lines = ["<b>Пользователи WhaleUnion</b>"]
    for row in rows:
        name = f"@{row['username']}" if row["username"] else (row["first_name"] or "—")
        rate = f"{row['listing_rate']}%" if row["listing_rate"] is not None else "—"
        lines.append(f"{name}\nID <code>{row['telegram_id']}</code>\nбаланс {row['usdt']} USDT · скрытый листинг {rate}")
    return "\n\n".join(lines)


@router.message(Command("users"))
async def users(message: Message) -> None:
    await message.answer(await users_text())


@router.message(Command("user"))
async def one_user(message: Message) -> None:
    parts = (message.text or "").split()
    if len(parts) < 2 or not parts[1].isdigit():
        await message.answer("Формат: /user 123456789")
        return
    text = await users_text(200)
    needle = parts[1]
    block = next((part for part in text.split("\n\n") if needle in part), None)
    await message.answer(block or "Пользователь не найден")


async def main() -> None:
    token = os.getenv("ADMIN_BOT_TOKEN", "")
    if not token or not ADMIN_ID:
        raise SystemExit("Нужны ADMIN_BOT_TOKEN и ADMIN_ID")
    logging.basicConfig(level=logging.INFO)
    await db.connect()
    bot = Bot(token)
    dp = Dispatcher()
    dp.include_router(router)
    await bot.delete_webhook(drop_pending_updates=True)
    log.info("Admin bot started")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
