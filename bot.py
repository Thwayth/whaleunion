"""
WhaleUnion — точка входа.
Запуск:  python bot.py
"""
import asyncio
import logging
import sys

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand

from config import config
from database import db
from handlers import get_routers
from handlers.errors import global_error_handler


async def set_commands(bot: Bot) -> None:
    """Команды в меню Telegram (кнопка «Меню» слева от поля ввода)."""
    await bot.set_my_commands([
        BotCommand(command="start", description="🐋 Запустить WhaleUnion"),
        BotCommand(command="menu", description="💰 Главная и баланс"),
    ])


async def on_startup(bot: Bot) -> None:
    await db.connect()
    await set_commands(bot)
    me = await bot.get_me()
    logging.info("WhaleUnion запущен как @%s", me.username)
    if not config.admin_id:
        logging.warning("ADMIN_ID не задан — кнопка поддержки будет недоступна")


async def on_shutdown(bot: Bot) -> None:
    await db.close()
    logging.info("WhaleUnion остановлен")


async def main() -> None:
    if not config.bot_token:
        sys.exit("❌ BOT_TOKEN не задан. Создай .env по образцу .env.example")

    bot = Bot(
        token=config.bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    # MemoryStorage подходит для старта; для продакшена — RedisStorage
    dp = Dispatcher(storage=MemoryStorage())

    dp.startup.register(on_startup)
    dp.shutdown.register(on_shutdown)
    dp.errors.register(global_error_handler)  # глобальный обработчик ошибок
    dp.include_routers(*get_routers())

    # Пропускаем апдейты, накопившиеся пока бот был выключен
    await bot.delete_webhook(drop_pending_updates=True)
    await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit) as e:
        if isinstance(e, SystemExit) and e.code not in (None, 0):
            raise
        logging.info("Бот остановлен вручную")
