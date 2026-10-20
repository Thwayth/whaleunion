"""
/start, /menu и навигация.
"""
from html import escape

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message

from database import db
from handlers.common import render_welcome, safe_edit, show_home
from keyboards.inline import MenuCB, main_menu_kb, section_kb, cancel_support_kb

router = Router(name="start")


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    user = message.from_user
    try:
        await db.ensure_user(user.id, user.username, user.full_name)
    except Exception:
        pass

    args = (message.text or "").split(maxsplit=1)
    start_param = args[1] if len(args) > 1 else ""

    if start_param.startswith("ref_"):
        from services.referral import attribute
        code = start_param[4:]
        try:
            await attribute(user.id, code, "bot")
        except Exception:
            pass

    if start_param == "support":
        from handlers.support import SupportStates
        await state.set_state(SupportStates.waiting_message)
        await message.answer(
            "💬 <b>Связь с поддержкой</b>\n\n"
            "Опиши свой вопрос одним сообщением — можно приложить скриншот.\n"
            "Администратор ответит прямо в этот чат.",
            reply_markup=cancel_support_kb(),
        )
        return

    await message.answer(render_welcome(), reply_markup=main_menu_kb())


@router.message(Command("menu"))
async def cmd_menu(message: Message, state: FSMContext) -> None:
    await state.clear()
    user = message.from_user
    try:
        await db.ensure_user(user.id, user.username, user.full_name)
    except Exception:
        pass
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
        "WhaleUnion — ваш личный океан для фьючерсной торговли.\n\n"
        "<b>Что можно делать:</b>\n"
        "• Торговать фьючерсами с плечом до 500x\n"
        "• Запускать торгового бота с автосетапами\n"
        "• Пополнять и выводить USDT\n"
        "• Получать доход со скрытых листингов (WhaleList)\n\n"
        "<b>Как заработать:</b>\n"
        "• Торгуй фьючерсами в терминале\n"
        "• Запусти торгового бота — он сам открывает сетапы\n"
        "• Включи WhaleList — пассивный доход со скрытых листингов"
    )
    await safe_edit(call, text, section_kb())
    await call.answer()


@router.callback_query(MenuCB.filter(F.action == "history"))
async def cb_history(call: CallbackQuery) -> None:
    text = (
        "📜 <b>История</b>\n\n"
        "Пополнения, выводы и сделки доступны в терминале."
    )
    await safe_edit(call, text, section_kb())
    await call.answer()
