"""
Общие функции для хендлеров.
"""
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import CallbackQuery, InlineKeyboardMarkup, Message

from keyboards.inline import main_menu_kb
from services.exchange import fetch_balance


def render_welcome(name: str = "") -> str:
    return (
        "🐋 <b>Ваш личный океан</b>\n\n"
        "Здесь можно торговать криптовалютой, следить за рынком и управлять балансом — "
        "всё внутри Telegram.\n\n"
        "Нажмите «Открыть WhaleUnion», чтобы начать. "
        "При первом входе мы коротко покажем, что тут есть."
    )


def render_balance(b) -> str:
    return render_welcome()


async def safe_edit(call: CallbackQuery, text: str, reply_markup: InlineKeyboardMarkup | None = None) -> None:
    try:
        await call.message.edit_text(text, reply_markup=reply_markup)
    except TelegramBadRequest as e:
        if "message is not modified" in str(e):
            return
        await call.message.answer(text, reply_markup=reply_markup)


async def show_home(target: Message | CallbackQuery, user_id: int) -> None:
    text = render_welcome()
    kb = main_menu_kb()
    if isinstance(target, CallbackQuery):
        await safe_edit(target, text, kb)
    else:
        await target.answer(text, reply_markup=kb)
