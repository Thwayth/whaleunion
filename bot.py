"""
WhaleUnion — точка входа: Core API (FastAPI) + Telegram-бот.

На Render рекомендуется webhook (ставь WEBHOOK_URL=https://твой-сервис.onrender.com).
Polling оставлен как fallback.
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
from aiogram.webhook.aiohttp_server import SimpleRequestHandler, setup_application
from aiohttp import web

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
    if wallet_service.enabled():
        try:
            from deposit_watch import watch_loop
            task = asyncio.create_task(watch_loop(wallet_handlers.notify_deposit_credited), name="deposit_watch")
            _background.add(task)
        except Exception:
            logging.exception("Автозачисление не запущено")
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


async def run_bot_polling() -> None:
    bot = Bot(
        token=config.bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    dp = Dispatcher(storage=MemoryStorage())

    dp.startup.register(on_startup)
    dp.shutdown.register(on_shutdown)
    dp.errors.register(global_error_handler)
    dp.include_routers(*get_routers())

    await bot.delete_webhook(drop_pending_updates=True)
    await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types(), handle_signals=False)


async def run_bot_webhook() -> None:
    """Webhook-режим: стабильнее на Render (не теряется при рестарте так сильно)."""
    webhook_url = os.getenv("WEBHOOK_URL", "").rstrip("/")
    if not webhook_url:
        raise RuntimeError("WEBHOOK_URL не задан")

    bot = Bot(
        token=config.bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    dp = Dispatcher(storage=MemoryStorage())

    dp.startup.register(on_startup)
    dp.shutdown.register(on_shutdown)
    dp.errors.register(global_error_handler)
    dp.include_routers(*get_routers())

    app = web.Application()
    webhook_path = "/webhook"
    SimpleRequestHandler(dispatcher=dp, bot=bot).register(app, path=webhook_path)
    setup_application(app, dp, bot=bot)

    # Запускаем aiohttp вместе с FastAPI нельзя просто, поэтому оставляем webhook как отдельный режим
    # для простоты: если WEBHOOK_URL задан — запускаем только бота на webhook, API отдельно
    # (либо пользователь запускает два сервиса на Render)
    await bot.set_webhook(f"{webhook_url}{webhook_path}", drop_pending_updates=True)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "0.0.0.0", int(os.getenv("PORT", "8080")))
    await site.start()
    logging.info("Webhook bot listening on %s%s", webhook_url, webhook_path)
    # Держим процесс
    await asyncio.Event().wait()


async def main() -> None:
    dsn = os.getenv("DATABASE_URL", "")
    if dsn:
        try:
            applied = await run_migrations(dsn)
            logging.info("Миграции применены: %s", applied or "новых нет")
        except Exception:
            logging.exception("Миграции не применились, API всё равно стартует")
    else:
        logging.warning("DATABASE_URL не задан — Core API будет недоступно (/health работает)")

    port = int(os.getenv("PORT", "8080"))
    webhook_url = os.getenv("WEBHOOK_URL", "").rstrip("/")

    if webhook_url and config.bot_token:
        logging.info("Запуск в режиме webhook")
        await run_bot_webhook()
        return

    # Fallback: API + polling бот в одном процессе (менее стабильно)
    server = uvicorn.Server(uvicorn.Config(core_api, host="0.0.0.0", port=port, log_level="info", proxy_headers=True))
    api_task = asyncio.create_task(server.serve(), name="api")
    tasks = {api_task}
    if config.bot_token:
        tasks.add(asyncio.create_task(run_bot_polling(), name="bot"))
    else:
        logging.error("BOT_TOKEN не задан: бот не запущен")

    done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    if api_task in done:
        for t in pending:
            t.cancel()
        if api_task.exception():
            raise api_task.exception()
        return
    logging.error("Бот остановился: %s. API продолжает работать", done.pop().exception())
    await asyncio.wait(pending)


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logging.info("Бот остановлен вручную")
