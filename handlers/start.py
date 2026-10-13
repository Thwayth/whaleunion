"""
/start, /menu и навигация по главной странице.
"""
from html import escape

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message

from database import db
from handlers.common import render_welcome, safe_edit, show_home
from handlers.support import SupportStates
from keyboards.inline import MenuCB, main_menu_kb, section_kb, cancel_support_kb
from services.exchange import fetch_balance

router = Router(name="start")


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    user = message.from_user
    await db.ensure_user(user.id, user.username, user.full_name)

    args = message.text.split(maxsplit=1)
    start_param = args[1] if len(args) > 1 else ""

    if start_param == "support":
        await state.set_state(SupportStates.waiting_message)
        await message.answer(
            "💬 <b>Связь с поддержкой</b>\n\n"
            "Опиши свой вопрос одним сообщением — можно приложить скриншот.\n"
            "Администратор ответит прямо в этот чат.",
            reply_markup=cancel_support_kb(),
        )
        return

    b = await fetch_balance(user.id)
    await message.answer(
        render_welcome(escape(user.first_name or "трейдер"), b.total),
        reply_markup=main_menu_kb(),
    )


@router.message(Command("menu"))
async def cmd_menu(message: Message, state: FSMContext) -> None:
    await state.clear()
    user = message.from_user
    await db.ensure_user(user.id, user.username, user.full_name)
    await show_home(message, user.id)


@router.callback_query(MenuCB.filter(F.action == "home"))
async def cb_home(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await show_home(call, call.from_user.id)
    await call.answer()


@router.callback_query(MenuCB.filter(F.action == "about"))
async def cb_about(call: CallbackQuery) -> None:
    text = (
        "🐳 <b>О проекте WhaleUnion</b>\n\n"
        "WhaleUnion — торговая среда для фьючерсной торговли.\n\n"
        "<b>Что доступно:</b>\n"
        "• Терминал с графиками и стаканом\n"
        "• Фьючерсы с плечом до 500x\n"
        "• Торговый бот с автоматическими сетапами\n"
        "• Пополнение и вывод USDT (TRC20 / BEP20 / ERC20)\n"
        "• История сделок и транзакций\n\n"
        "Открой терминал кнопкой ниже."
    )
    await safe_edit(call, text, section_kb())
    await call.answer()


@router.callback_query(MenuCB.filter(F.action == "history"))
async def cb_history(call: CallbackQuery) -> None:
    text = (
        "📜 <b>История транзакций</b>\n\n"
        "Здесь будут пополнения, выводы и сделки.\n"
        "Открой терминал, чтобы увидеть полную историю."
    )
    await safe_edit(call, text, section_kb())
    await call.answer()


@router.callback_query(MenuCB.filter(F.action == "refresh"))
async def cb_refresh(call: CallbackQuery) -> None:
    await show_home(call, call.from_user.id)
    await call.answer("Обновлено ✅")
