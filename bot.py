"""
WhaleUnion — точка входа: Core API (FastAPI) + Telegram-бот.

Режимы бота:
  • webhook — на Render (есть RENDER_EXTERNAL_URL) или если задан WEBHOOK_BASE_URL.
    Апдейты приходят POST-запросом на  <base>/tg/webhook  в тот же FastAPI-процесс.
    Перекрытие инстансов при деплое на Render не создаёт конфликтов: Telegram
    просто шлёт апдейты на URL, а не раздаёт их «последнему, кто вызвал getUpdates».
  • polling — локально (нет ни RENDER_EXTERNAL_URL, ни WEBHOOK_BASE_URL),
    либо принудительно через BOT_MODE=polling.

Важно: в webhook-режиме webhook НИКОГДА не удаляется при остановке — при деплое
старый инстанс гасится уже после старта нового и снёс бы ему webhook.
"""
import asyncio
import hashlib
import hmac
import logging
import os
import sys
from pathlib import Path

import uvicorn
from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand, MenuButtonWebApp, Update, WebAppInfo
from fastapi import Request
from fastapi.responses import JSONResponse, Response

from config import config
from database import db
from handlers import get_routers
from handlers.errors import global_error_handler
from handlers import wallet as wallet_handlers
from services import wallet as wallet_service

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))
from wu_api.main import app as core_api  # noqa: E402
from wu_api.migrate import run_migrations  # noqa: E402

log = logging.getLogger("bot")

WEBHOOK_PATH = "/tg/webhook"
WEBHOOK_CHECK_INTERVAL = 120  # с; сторож переустанавливает webhook, если его кто-то снял

_status: dict = {"bot": "starting", "mode": None}
_background: set[asyncio.Task] = set()


def _spawn(coro, name: str) -> asyncio.Task:
    task = asyncio.create_task(coro, name=name)
    _background.add(task)
    task.add_done_callback(_background.discard)
    return task


# ---------------------------------------------------------------- настройки режима

def _webhook_base() -> str:
    base = (os.getenv("WEBHOOK_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL") or "").strip()
    return base.rstrip("/")


def _bot_mode() -> str:
    forced = os.getenv("BOT_MODE", "").strip().lower()
    if forced in ("polling", "webhook"):
        return forced
    return "webhook" if _webhook_base() else "polling"


def _webhook_secret() -> str:
    """Секрет для заголовка X-Telegram-Bot-Api-Secret-Token.

    Берётся из WEBHOOK_SECRET, иначе стабильно выводится из токена бота —
    одинаковый у всех инстансов, отдельная переменная окружения не нужна.
    """
    explicit = os.getenv("WEBHOOK_SECRET", "").strip()
    if explicit:
        return explicit
    return hashlib.sha256(f"wu-webhook:{config.bot_token}".encode()).hexdigest()[:48]


# ---------------------------------------------------------------- жизненный цикл бота

async def set_commands(bot: Bot) -> None:
    await bot.set_my_commands([
        BotCommand(command="start", description="🐳 Запустить WhaleUnion"),
        BotCommand(command="menu", description="💰 Главная и баланс"),
        BotCommand(command="wallet", description="💳 Внутренний кошелёк"),
        BotCommand(command="users", description="👥 Пользователи"),
    ])
    if config.webapp_url:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="Торговый терминал", web_app=WebAppInfo(url=config.webapp_url))
        )


async def on_startup(bot: Bot) -> None:
    await db.connect()
    try:
        await set_commands(bot)
    except Exception:
        log.exception("Не удалось выставить команды/кнопку меню")
    wallet_handlers.set_bot(bot)
    if wallet_service.enabled():
        try:
            from deposit_watch import watch_loop
            _spawn(watch_loop(wallet_handlers.notify_deposit_credited), "deposit_watch")
        except Exception:
            logging.exception("Автозачисление не запущено")
        try:
            from services.listing_accrual import accrual_loop
            _spawn(accrual_loop(), "listing_accrual")
        except Exception:
            logging.exception("WhaleList accrual не запущен")
    else:
        logging.warning("DATABASE_URL не задан — кошелёк и автозачисление пополнений выключены")
    me = await bot.get_me()
    _status["bot"] = f"running as @{me.username}"
    logging.info("WhaleUnion запущен как @%s", me.username)
    if not config.admin_id:
        logging.warning("ADMIN_ID не задан — кнопка поддержки будет недоступна")


async def on_shutdown(bot: Bot) -> None:
    for task in list(_background):
        task.cancel()
    await wallet_service.close()
    await db.close()
    _status["bot"] = "stopped"
    logging.info("WhaleUnion остановлен")


def build_bot() -> tuple[Bot, Dispatcher]:
    bot = Bot(token=config.bot_token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher(storage=MemoryStorage())
    dp.startup.register(on_startup)
    dp.shutdown.register(on_shutdown)
    dp.errors.register(global_error_handler)
    dp.include_routers(*get_routers())
    return bot, dp


# ---------------------------------------------------------------- webhook

def install_webhook_route(bot: Bot, dp: Dispatcher, secret: str) -> None:
    """Регистрирует POST /tg/webhook в Core API."""

    async def telegram_webhook(request: Request) -> Response:
        token = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
        if not hmac.compare_digest(token, secret):
            return JSONResponse({"ok": False}, status_code=403)
        try:
            update = Update.model_validate(await request.json(), context={"bot": bot})
        except Exception:
            log.exception("Некорректный апдейт от Telegram")
            return JSONResponse({"ok": True})  # 200, чтобы Telegram не ретраил мусор
        # Отвечаем Telegram сразу, обработку ведём в фоне — так нет таймаутов и повторов
        _spawn(dp.feed_update(bot, update), f"update-{update.update_id}")
        return JSONResponse({"ok": True})

    core_api.add_api_route(WEBHOOK_PATH, telegram_webhook, methods=["POST"], include_in_schema=False)

    async def bot_status(request: Request) -> Response:
        admin_id = int(os.getenv("ADMIN_ID", "0") or "0")
        if not admin_id:
            return JSONResponse({"error": "not configured"}, status_code=403)
        auth = request.headers.get("authorization", "")
        try:
            from wu_api.auth import user_from_authorization
            user = user_from_authorization(auth)
            if user.id != admin_id:
                return JSONResponse({"error": "forbidden"}, status_code=403)
        except Exception:
            return JSONResponse({"error": "unauthorized"}, status_code=401)
        try:
            info = await bot.get_webhook_info()
            webhook = {
                "url": info.url,
                "pending": info.pending_update_count,
                "last_error": info.last_error_message,
                "last_error_date": info.last_error_date.isoformat() if info.last_error_date else None,
            }
        except Exception as e:  # noqa: BLE001
            webhook = {"error": str(e)}
        return JSONResponse({**_status, "webhook": webhook})

    core_api.add_api_route("/tg/status", bot_status, methods=["GET"], include_in_schema=False)


async def ensure_webhook(bot: Bot, dp: Dispatcher, url: str, secret: str) -> None:
    await bot.set_webhook(
        url=url,
        secret_token=secret,
        allowed_updates=dp.resolve_used_update_types(),
        drop_pending_updates=False,
        max_connections=40,
    )
    info = await bot.get_webhook_info()
    log.info("Webhook: url=%s pending=%s last_error=%s", info.url, info.pending_update_count, info.last_error_message)


async def webhook_watchdog(bot: Bot, dp: Dispatcher, url: str, secret: str) -> None:
    """Если webhook кто-то снял (например, где-то запустили этот токен в polling) — вернуть."""
    while True:
        await asyncio.sleep(WEBHOOK_CHECK_INTERVAL)
        try:
            info = await bot.get_webhook_info()
            if info.url != url:
                log.warning("Webhook сброшен (сейчас %r) — переустанавливаю", info.url)
                await ensure_webhook(bot, dp, url, secret)
            elif info.last_error_message:
                log.warning("Telegram сообщает об ошибке доставки: %s", info.last_error_message)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Проверка webhook не удалась")


# ---------------------------------------------------------------- polling (локально)

async def run_bot_polling(bot: Bot, dp: Dispatcher) -> None:
    await bot.delete_webhook(drop_pending_updates=False)
    await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types(), handle_signals=False)


# ---------------------------------------------------------------- main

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

    bot = dp = None
    mode = _bot_mode()
    secret = _webhook_secret()
    if config.bot_token:
        bot, dp = build_bot()
        if mode == "webhook":
            install_webhook_route(bot, dp, secret)
    else:
        logging.error("BOT_TOKEN не задан: бот не запущен")
    _status["mode"] = mode if bot else None

    port = int(os.getenv("PORT", "8080"))
    server = uvicorn.Server(uvicorn.Config(core_api, host="0.0.0.0", port=port, log_level="info", proxy_headers=True))
    api_task = asyncio.create_task(server.serve(), name="api")

    if bot is None:
        await api_task
        return

    if mode == "webhook":
        logging.info("Запуск в режиме webhook")
        try:
            await dp.emit_startup(bot=bot, dispatcher=dp)
            # Ставим webhook, когда сервер уже слушает порт
            while not server.started and not api_task.done():
                await asyncio.sleep(0.1)
            url = _webhook_base() + WEBHOOK_PATH
            await ensure_webhook(bot, dp, url, secret)
            _spawn(webhook_watchdog(bot, dp, url, secret), "webhook_watchdog")
        except Exception:
            logging.exception("Бот не поднялся в webhook-режиме, API продолжает работать")
        try:
            await api_task
        finally:
            # webhook не удаляем намеренно — см. docstring модуля
            try:
                await dp.emit_shutdown(bot=bot, dispatcher=dp)
            finally:
                await bot.session.close()
        return

    logging.info("Запуск в режиме polling")
    bot_task = asyncio.create_task(run_bot_polling(bot, dp), name="bot")
    done, pending = await asyncio.wait({api_task, bot_task}, return_when=asyncio.FIRST_COMPLETED)
    if api_task in done:
        bot_task.cancel()
        await asyncio.gather(bot_task, return_exceptions=True)
        await bot.session.close()
        if api_task.exception():
            raise api_task.exception()
        return
    logging.error("Бот остановился: %s. API продолжает работать", bot_task.exception())
    await api_task


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logging.info("Бот остановлен вручную")
