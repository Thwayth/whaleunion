"""
Общие функции для хендлеров: текст главной страницы и безопасный показ экрана.
"""
from datetime import datetime

from aiogram.exceptions import TelegramBadRequest
from aiogram.types import CallbackQuery, InlineKeyboardMarkup, Message

from database import Balance
from keyboards.inline import main_menu_kb
from services.exchange import fetch_balance


def _money(value: float) -> str:
    """1234.5 -> '1 234.50'"""
    return f"{value:,.2f}".replace(",", " ")


def _pnl(value: float) -> str:
    """PNL со знаком и цветным индикатором."""
    if value > 0:
        return f"🟢 +{_money(value)}"
    if value < 0:
        return f"🔴 −{_money(abs(value))}"
    return f"⚪️ {_money(0)}"


def render_balance(b: Balance) -> str:
    """Текст стартовой страницы с балансом (HTML)."""
    status = "🟢 Запущен" if b.bot_running else "⚪️ Остановлен"
    lines = [
        "🐋 <b>WhaleUnion · Главная</b>",
        "",
        f"💰 <b>Общий баланс:</b> <code>{_money(b.total)}</code> USDT",
        f"💵 <b>Доступно:</b> <code>{_money(b.available)}</code> USDT",
    ]
    # Строку «В позиции» показываем только если позиция есть
    if b.in_position > 0:
        lines.append(f"📌 <b>В позиции:</b> <code>{_money(b.in_position)}</code> USDT")
    lines += [
        "",
        "📈 <b>PNL</b>",
        f"   Реализованный: <code>{_pnl(b.realized_pnl)}</code>",
        f"   Нереализованный: <code>{_pnl(b.unrealized_pnl)}</code>",
        "",
        f"🤖 Статус: {status}",
        f"🕒 <i>Обновлено: {datetime.now().strftime('%H:%M:%S')}</i>",
        "",
        "<i>Демо-режим: биржа ещё не подключена.</i>",
    ]
    return "\n".join(lines)


async def safe_edit(
    call: CallbackQuery, text: str, reply_markup: InlineKeyboardMarkup | None = None
) -> None:
    """
    Редактирует сообщение под кнопкой. Если редактировать нельзя
    (слишком старое, удалено, это не текст) — отправляет новое.
    Ошибку «message is not modified» просто игнорирует.
    """
    try:
        await call.message.edit_text(text, reply_markup=reply_markup)
    except TelegramBadRequest as e:
        if "message is not modified" in str(e):
            return
        await call.message.answer(text, reply_markup=reply_markup)


async def show_home(target: Message | CallbackQuery, user_id: int) -> None:
    """Показать главную страницу: отредактировать (callback) или отправить (message)."""
    b = await fetch_balance(user_id)
    text = render_balance(b)
    kb = main_menu_kb(b.bot_running)
    if isinstance(target, CallbackQuery):
        await safe_edit(target, text, kb)
    else:
        await target.answer(text, reply_markup=kb)
