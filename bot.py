"""
WhaleUnion — точка входа.
Запуск:  python bot.py

На хостингах вроде Render (Web Service) приложение обязано слушать HTTP-порт
из переменной PORT — поэтому рядом с ботом крутится маленький health-сервер.
Локально он тоже запускается (на порту 8080), это ничему не мешает.
"""
import asyncio
import logging
import os

from aiohttp import web
from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand, MenuButtonWebApp, WebAppInfo

from config import config
from database import db
from handlers import get_routers
from handlers.errors import global_error_handler

# Состояние для health-эндпоинта
_status = {"bot": "starting"}


async def start_health_server() -> web.AppRunner:
    """HTTP-сервер: / и /health отвечают статусом бота."""

    async def health(_: web.Request) -> web.Response:
        return web.json_response({"service": "whaleunion", **_status})

    app = web.Application()
    app.router.add_get("/", health)
    app.router.add_get("/health", health)

    runner = web.AppRunner(app)
    await runner.setup()
    port = int(os.getenv("PORT", "8080"))
    await web.TCPSite(runner, "0.0.0.0", port).start()
    logging.info("Health-сервер слушает порт %s", port)
    return runner


async def set_commands(bot: Bot) -> None:
    """Команды в меню Telegram (кнопка «Меню» слева от поля ввода)."""
    await bot.set_my_commands([
        BotCommand(command="start", description="🐋 Запустить WhaleUnion"),
        BotCommand(command="menu", description="💰 Главная и баланс"),
    ])
    # Синяя кнопка слева от поля ввода открывает Mini App
    if config.webapp_url:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="Терминал", web_app=WebAppInfo(url=config.webapp_url))
        )


async def on_startup(bot: Bot) -> None:
    await db.connect()
    await set_commands(bot)
    me = await bot.get_me()
    _status["bot"] = f"running as @{me.username}"
    logging.info("WhaleUnion запущен как @%s", me.username)
    if not config.admin_id:
        logging.warning("ADMIN_ID не задан — кнопка поддержки будет недоступна")


async def on_shutdown(bot: Bot) -> None:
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
    await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())


async def main() -> None:
    runner = await start_health_server()
    try:
        if not config.bot_token:
            # Не падаем: на хостинге сервис должен оставаться живым, пока
            # токен не добавят в переменные окружения (после этого будет рестарт)
            _status["bot"] = "waiting for BOT_TOKEN"
            logging.error("❌ BOT_TOKEN не задан. Добавь его в .env или в Environment на хостинге")
            await asyncio.Event().wait()
        else:
            await run_bot()
    finally:
        await runner.cleanup()


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logging.info("Бот остановлен вручную")
