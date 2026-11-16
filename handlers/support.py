"""
Поддержка — сторона пользователя.

Сценарий (FSM):
  1. Пользователь жмёт «Связаться с поддержкой» -> состояние waiting_message.
  2. Любое его следующее сообщение (текст, фото, документ, голос...) уходит админу
     вместе с карточкой: имя, @username, user_id.
  3. Мы запоминаем id сообщений у админа, чтобы его reply вернулся пользователю
     (см. handlers/admin.py).
"""
import logging
from html import escape

from aiogram import Bot, F, Router
from aiogram.exceptions import TelegramAPIError
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from config import ADMIN_ID
from database import db
from handlers.common import safe_edit, show_home
from keyboards.inline import MenuCB, admin_reply_kb, back_kb, cancel_support_kb

router = Router(name="support")
log = logging.getLogger(__name__)


class SupportStates(StatesGroup):
    waiting_message = State()


SUPPORT_PROMPT = (
    "💬 <b>Связь с поддержкой</b>\n\n"
    "Опиши свой вопрос одним сообщением — можно приложить скриншот.\n"
    "Администратор ответит прямо в этот чат."
)


async def _prompt_support(call: CallbackQuery, state: FSMContext) -> None:
    if not ADMIN_ID:
        await call.answer("Поддержка временно недоступна", show_alert=True)
        return

    await state.set_state(SupportStates.waiting_message)
    text = SUPPORT_PROMPT
    if call.message and (call.message.video or call.message.photo or call.message.document):
        await call.message.answer(text, reply_markup=cancel_support_kb(), parse_mode="HTML")
    else:
        await safe_edit(call, text, cancel_support_kb())
    await call.answer()


@router.callback_query(F.data == "support")
async def cb_support_plain(call: CallbackQuery, state: FSMContext) -> None:
    await _prompt_support(call, state)


@router.callback_query(MenuCB.filter(F.action == "support"))
async def cb_support(call: CallbackQuery, state: FSMContext) -> None:
    await _prompt_support(call, state)


@router.message(SupportStates.waiting_message)
async def support_message(message: Message, state: FSMContext, bot: Bot) -> None:
    """Пересылаем обращение админу."""
    user = message.from_user
    username = f"@{escape(user.username)}" if user.username else "—"

    header = (
        "📩 <b>Новое обращение в поддержку</b>\n\n"
        f"👤 {escape(user.full_name)}\n"
        f"🔗 {username}\n"
        f"🆔 <code>{user.id}</code>\n"
    )

    try:
        if message.text:
            # Текст кладём прямо в карточку — админу удобнее
            card = await bot.send_message(
                ADMIN_ID,
                f"{header}\n💬 {escape(message.text)}\n\n"
                "<i>Ответь reply на это сообщение или нажми кнопку.</i>",
                reply_markup=admin_reply_kb(user.id),
            )
            await db.link_support_message(card.message_id, user.id)
        else:
            # Медиа: сначала копия сообщения, затем карточка с данными пользователя
            copied = await bot.copy_message(ADMIN_ID, message.chat.id, message.message_id)
            card = await bot.send_message(
                ADMIN_ID,
                f"{header}\n⬆️ Вложение выше.\n\n"
                "<i>Ответь reply на любое из двух сообщений или нажми кнопку.</i>",
                reply_markup=admin_reply_kb(user.id),
            )
            await db.link_support_message(copied.message_id, user.id)
            await db.link_support_message(card.message_id, user.id)
    except TelegramAPIError as e:
        # Самая частая причина — админ ни разу не нажал /start у бота
        log.error("Не удалось доставить обращение админу %s: %s", ADMIN_ID, e)
        await message.answer(
            "⚠️ Не получилось доставить сообщение. Попробуй позже.",
            reply_markup=back_kb(),
        )
        return

    await state.clear()
    await message.answer("✅ Сообщение отправлено! Ответ придёт сюда же.")
    await show_home(message, user.id)
