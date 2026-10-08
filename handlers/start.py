"""
/start, /menu и навигация по главной странице.
"""
from html import escape

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message

from database import db
from handlers.common import render_balance, safe_edit, show_home
from keyboards.inline import MenuCB, main_menu_kb, section_kb
from services.exchange import fetch_balance, start_trading, stop_trading

router = Router(name="start")

WELCOME_TEXT = (
    "👋 Привет, <b>{name}</b>!\n\n"
    "Добро пожаловать в 🐋 <b>WhaleUnion</b> — платформу для создания "
    "и запуска торговых ботов по фьючерсам.\n\n"
    "Здесь ты можешь:\n"
    "• 💰 управлять балансом\n"
    "• 🚀 запускать стратегии\n"
    "• 💬 получать поддержку\n\n"
    "Ниже — твоя главная страница 👇"
)


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    """Приветствие + главная страница с балансом."""
    await state.clear()  # сбрасываем незавершённые диалоги (например, с поддержкой)
    user = message.from_user
    await db.ensure_user(user.id, user.username, user.full_name)

    await message.answer(WELCOME_TEXT.format(name=escape(user.first_name or "трейдер")))
    await show_home(message, user.id)


@router.message(Command("menu"))
async def cmd_menu(message: Message, state: FSMContext) -> None:
    """Быстрый возврат на главную командой."""
    await state.clear()
    user = message.from_user
    await db.ensure_user(user.id, user.username, user.full_name)
    await show_home(message, user.id)


@router.callback_query(MenuCB.filter(F.action == "home"))
async def cb_home(call: CallbackQuery, state: FSMContext) -> None:
    """Кнопка «На главную» (и «Отмена» в диалоге поддержки)."""
    await state.clear()
    await show_home(call, call.from_user.id)
    await call.answer()


@router.callback_query(MenuCB.filter(F.action == "refresh"))
async def cb_refresh(call: CallbackQuery) -> None:
    await show_home(call, call.from_user.id)
    await call.answer("Баланс обновлён ✅")


@router.callback_query(MenuCB.filter(F.action == "launch"))
async def cb_launch(call: CallbackQuery) -> None:
    """
    Запуск WhaleUnion (заглушка): сообщаем об успехе и показываем
    стартовую страницу с балансом.
    """
    user_id = call.from_user.id
    b = await start_trading(user_id)
    await call.answer("🚀 WhaleUnion запущен")
    await safe_edit(call, "✅ <b>WhaleUnion успешно запущен</b>")
    # Главную отправляем отдельным сообщением, чтобы подтверждение осталось в чате
    await call.message.answer(render_balance(b), reply_markup=main_menu_kb(b.bot_running))


@router.callback_query(MenuCB.filter(F.action == "stop"))
async def cb_stop(call: CallbackQuery) -> None:
    b = await stop_trading(call.from_user.id)
    await call.answer("⏹ WhaleUnion остановлен")
    await safe_edit(call, render_balance(b), main_menu_kb(b.bot_running))


@router.callback_query(MenuCB.filter(F.action == "strategies"))
async def cb_strategies(call: CallbackQuery) -> None:
    """Раздел «Мои стратегии» — заглушка."""
    b = await fetch_balance(call.from_user.id)
    active = "🟢 Demo Grid · BTCUSDT" if b.bot_running else "— нет активных"
    text = (
        "📊 <b>Мои стратегии</b>\n\n"
        f"Активная: {active}\n\n"
        "Скоро здесь появятся:\n"
        "• Grid / DCA / Trend-following\n"
        "• Настройка плеча, TP/SL, размера позиции\n"
        "• Статистика по каждой стратегии"
    )
    await safe_edit(call, text, section_kb())
    await call.answer()


@router.callback_query(MenuCB.filter(F.action == "settings"))
async def cb_settings(call: CallbackQuery) -> None:
    """Раздел «Настройки» — заглушка."""
    user = call.from_user
    text = (
        "⚙️ <b>Настройки</b>\n\n"
        f"🆔 Твой ID: <code>{user.id}</code>\n"
        f"👤 Username: @{escape(user.username) if user.username else '—'}\n"
        "🏦 Биржа: <i>не подключена</i>\n"
        "🔑 API-ключи: <i>не заданы</i>\n\n"
        "Подключение Binance Futures / Bybit появится в следующем обновлении."
    )
    await safe_edit(call, text, section_kb())
    await call.answer()
