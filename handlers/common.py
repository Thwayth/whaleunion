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


def render_welcome(name: str, balance: float = 0) -> str:
    """Красивое приветствие без демо-режима."""
    return (
        f"👋 Привет, <b>{name}</b>!\n\n"
        "🐳 <b>WhaleUnion</b> — торговая среда для фьючерсов.\n\n"
        "Здесь ты можешь:\n"
        "• 💰 торговать фьючерсами с плечом до 500x\n"
        "• 🤖 запускать торгового бота\n"
        "• 💳 пополнять и выводить USDT\n"
        "• 📊 смотреть историю сделок\n\n"
        f"💰 Баланс: <b>{_money(balance)}</b> USDT\n\n"
        "Выбери раздел ниже 👇"
    )


def render_balance(b: Balance) -> str:
    """Оставлено для совместимости."""
    return render_welcome("трейдер", b.total)


async def safe_edit(
    call: CallbackQuery, text: str, reply_markup: InlineKeyboardMarkup | None = None
) -> None:
    try:
        await call.message.edit_text(text, reply_markup=reply_markup)
    except TelegramBadRequest as e:
        if "message is not modified" in str(e):
            return
        await call.message.answer(text, reply_markup=reply_markup)


async def show_home(target: Message | CallbackQuery, user_id: int) -> None:
    b = await fetch_balance(user_id)
    text = render_welcome(getattr(target, "from_user", None) and target.from_user.first_name or "трейдер", b.total)
    kb = main_menu_kb(False)
    if isinstance(target, CallbackQuery):
        await safe_edit(target, text, kb)
    else:
        await target.answer(text, reply_markup=kb)
