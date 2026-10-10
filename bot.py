"""
WhaleUnion — точка входа: Core API (FastAPI) + Telegram-бот в одном процессе.
Запуск:  python bot.py

  • HTTP на $PORT (по умолчанию 8080): /health, /health/ready и /api/* — WhaleUnion Core API.
  • Если задан DATABASE_URL — перед стартом применяются миграции из backend/migrations.
  • Если задан BOT_TOKEN — параллельно запускается бот (polling).
"""
import asyncio
import logging
import os
import sys
from pathlib import Path

import uvicorn
from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand, MenuButtonWebApp, WebAppInfo

from config import config
from database import db
from handlers import get_routers
from handlers.errors import global_error_handler
from handlers import wallet as wallet_handlers
from services import wallet as wallet_service

# Core API живёт в backend/ (пакет wu_api)
sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))
from wu_api.main import app as core_api  # noqa: E402
from wu_api.migrate import run_migrations  # noqa: E402

_status = {"bot": "starting"}
_background: set[asyncio.Task] = set()


async def set_commands(bot: Bot) -> None:
    """Команды в меню Telegram (кнопка «Меню» слева от поля ввода)."""
    await bot.set_my_commands([
        BotCommand(command="start", description="🐋 Запустить WhaleUnion"),
        BotCommand(command="menu", description="💰 Главная и баланс"),
        BotCommand(command="wallet", description="💳 Кошелёк: пополнить, вывести, история"),
        BotCommand(command="users", description="👥 Пользователи"),
    ])
    # Синяя кнопка слева от поля ввода открывает Mini App
    if config.webapp_url:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="Терминал", web_app=WebAppInfo(url=config.webapp_url))
        )


async def on_startup(bot: Bot) -> None:
    await db.connect()
    await set_commands(bot)
    wallet_handlers.set_bot(bot)
    # Автозачисление пополнений: нужен Postgres (схема wallet)
    if wallet_service.enabled():
        from deposit_watch import watch_loop
        task = asyncio.create_task(watch_loop(wallet_handlers.notify_deposit_credited), name="deposit_watch")
        _background.add(task)
        admin_token = os.getenv("ADMIN_BOT_TOKEN", "")
        if admin_token:
            from admin_bot import router as admin_users_router
            admin_bot = Bot(admin_token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
            admin_dp = Dispatcher()
            admin_dp.include_router(admin_users_router)
            task = asyncio.create_task(admin_dp.start_polling(admin_bot), name="admin_bot")
            _background.add(task)
            logging.info("Отдельный бот пользователей запущен")
    else:
        logging.warning("DATABASE_URL не задан — кошелёк и автозачисление пополнений выключены")
    me = await bot.get_me()
    _status["bot"] = f"running as @{me.username}"
    logging.info("WhaleUnion запущен как @%s", me.username)
    if not config.admin_id:
        logging.warning("ADMIN_ID не задан — кнопка поддержки будет недоступна")


async def on_shutdown(bot: Bot) -> None:
    for task in _background:
        task.cancel()
    await wallet_service.close()
    await db.close()
    _status["bot"] = "stopped"
    logging.info("WhaleUnion остановлен")


async def run_bot() -> None:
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
    # Сигналы (SIGTERM от Render) обрабатывает uvicorn — он и останавливает весь процесс
    await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types(), handle_signals=False)


async def main() -> None:
    # 1. Миграции до старта API: схема всегда соответствует коду
    dsn = os.getenv("DATABASE_URL", "")
    if dsn:
        applied = await run_migrations(dsn)
        logging.info("Миграции применены: %s", applied or "новых нет")
    else:
        logging.warning("DATABASE_URL не задан — Core API будет недоступно (/health работает)")

    # 2. Core API на $PORT
    port = int(os.getenv("PORT", "8080"))
    server = uvicorn.Server(uvicorn.Config(core_api, host="0.0.0.0", port=port, log_level="info", proxy_headers=True))
    tasks = {asyncio.create_task(server.serve(), name="api")}

    # 3. Бот — если есть токен
    if config.bot_token:
        tasks.add(asyncio.create_task(run_bot(), name="bot"))
    else:
        logging.error("❌ BOT_TOKEN не задан: бот не запущен, проверка initData в API работать не будет")

    done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    for t in pending:
        t.cancel()
    for t in done:
        if t.exception():
            raise t.exception()


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logging.info("Бот остановлен вручную")
