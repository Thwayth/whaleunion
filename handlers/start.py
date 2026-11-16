"""
/start, /menu и навигация.
"""
import logging
from pathlib import Path

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, FSInputFile, Message

from database import db
from handlers.common import safe_edit, show_home
from keyboards.inline import (
    DEPOSIT_BTN,
    HISTORY_BTN,
    LEGACY_HISTORY_BTN,
    MENU_BTN,
    SUPPORT_BTN,
    WALLET_BTN,
    WITHDRAW_BTN,
    MenuCB,
    cancel_support_kb,
    main_reply_kb,
    section_kb,
    START_SUPPORT_BTN,
    LEGACY_SUPPORT_BTN,
)

router = Router(name="start")
log = logging.getLogger(__name__)

START_VIDEO = Path(__file__).resolve().parents[1] / "davinci_premium_cinematic_promo_video_for_whaleunion___off.mp4"
START_CAPTION = (
    "<b>WhaleUnion — официальная биржа в Telegram</b>\n\n"
    "Торгуй прямо в мессенджере.\n"
    "Единый депозит • Терминал • Торговый бот"
)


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

    panel = main_reply_kb()
    if START_VIDEO.is_file():
        try:
            await message.answer_video(
                video=FSInputFile(str(START_VIDEO)),
                caption=START_CAPTION,
                parse_mode="HTML",
                supports_streaming=True,
                reply_markup=panel,
            )
            return
        except Exception as e:
            log.warning("start video send failed: %s", e)

    await message.answer(START_CAPTION, parse_mode="HTML", reply_markup=panel)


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
async def cb_history(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    from handlers.wallet import show_history
    await show_history(call, 0)
    await call.answer()


@router.message(F.text == WALLET_BTN)
async def text_wallet(message: Message, state: FSMContext) -> None:
    await state.clear()
    from handlers.wallet import show_wallet
    await show_wallet(message, message.from_user.id)


@router.message(F.text == DEPOSIT_BTN)
async def text_deposit(message: Message, state: FSMContext) -> None:
    await state.clear()
    from handlers.wallet import prompt_deposit
    await prompt_deposit(message)


@router.message(F.text == WITHDRAW_BTN)
async def text_withdraw(message: Message, state: FSMContext) -> None:
    await state.clear()
    from handlers.wallet import prompt_withdraw
    await prompt_withdraw(message)


@router.message(F.text.in_({HISTORY_BTN, LEGACY_HISTORY_BTN}))
async def text_history(message: Message, state: FSMContext) -> None:
    await state.clear()
    from handlers.wallet import show_history
    await show_history(message, 0)


@router.message(F.text == MENU_BTN)
async def text_menu(message: Message, state: FSMContext) -> None:
    await state.clear()
    await show_home(message, message.from_user.id)


@router.message(F.text.in_({START_SUPPORT_BTN, LEGACY_SUPPORT_BTN, SUPPORT_BTN}))
async def text_support(message: Message, state: FSMContext) -> None:
    from config import ADMIN_ID
    from handlers.support import SupportStates
    if not ADMIN_ID:
        await message.answer("Поддержка временно недоступна.")
        return
    await state.set_state(SupportStates.waiting_message)
    await message.answer(
        "💬 <b>Связь с поддержкой</b>\n\n"
        "Опиши свой вопрос одним сообщением — можно приложить скриншот.\n"
        "Администратор ответит прямо в этот чат.",
        reply_markup=cancel_support_kb(),
    )
