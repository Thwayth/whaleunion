"""
Общие функции для хендлеров.
"""
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import CallbackQuery, InlineKeyboardMarkup, Message

from keyboards.inline import main_menu_kb, main_reply_kb


def render_welcome(name: str = "") -> str:
    return (
        "🐋 <b>Ваш личный океан</b>\n\n"
        "Внизу чата — внутренний кошелёк биржи. Пополнить, вывести и смотреть баланс "
        "можно сразу, без отдельного приложения.\n\n"
        "Терминал открывается кнопкой «Терминал»."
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
    from handlers.wallet import wallet_text

    text = await wallet_text(user_id)
    if isinstance(target, CallbackQuery):
        await safe_edit(target, text, main_menu_kb())
    else:
        await target.answer(text, reply_markup=main_reply_kb())
