"""
Поддержка — сторона админа.

Два способа ответить пользователю:
  • Reply (свайп/«Ответить») на карточку обращения в чате с ботом.
  • Кнопка «✍️ Ответить» под карточкой -> бот ждёт следующее сообщение админа.

Работает для текста и любых вложений (copy_message).
Роутер срабатывает только для ADMIN_ID.
"""
import logging
from html import escape

from aiogram import Bot, F, Router
from aiogram.exceptions import TelegramAPIError, TelegramForbiddenError
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from config import ADMIN_ID
from database import db
from keyboards.inline import AdminCB, admin_cancel_kb
from services import wallet as wallet_service

router = Router(name="admin")
# Все хендлеры этого роутера — только для админа
router.message.filter(F.from_user.id == ADMIN_ID)
router.callback_query.filter(F.from_user.id == ADMIN_ID)

log = logging.getLogger(__name__)


class AdminStates(StatesGroup):
    waiting_reply = State()


@router.message(Command("users"))
async def list_users(message: Message) -> None:
    if not wallet_service.enabled():
        await message.answer("База недоступна")
        return
    pool = await wallet_service.pool()
    rows = await pool.fetch("""
        select u.telegram_id, u.username, u.first_name,
               coalesce((
                 select sum(la.balance) from wu.ledger_accounts la
                 join wu.accounts a on a.id = la.account_id
                 where a.user_id = u.id and a.book = 'paper' and la.asset = 'USDT' and la.kind = 'available'
               ), 0) as usdt,
               o.listing_rate
        from wu.users u
        left join wu.admin_overrides o on o.telegram_id = u.telegram_id
        order by u.last_seen_at desc nulls last
        limit 50
    """)
    if not rows:
        await message.answer("Пользователей пока нет")
        return
    lines = ["<b>Пользователи</b>"]
    for row in rows:
        name = f"@{escape(row['username'])}" if row["username"] else escape(row["first_name"] or "—")
        rate = f"{row['listing_rate']}%" if row["listing_rate"] is not None else "—"
        lines.append(f"{name} · <code>{row['telegram_id']}</code>\nбаланс {row['usdt']} USDT · листинг {rate}")
    await message.answer("\n\n".join(lines))


async def deliver_reply(bot: Bot, admin_msg: Message, user_id: int) -> None:
    """Отправить ответ админа пользователю и сообщить админу результат."""
    try:
        if admin_msg.text:
            await bot.send_message(
                user_id, f"💬 <b>Ответ поддержки WhaleUnion</b>\n\n{escape(admin_msg.text)}"
            )
        else:
            await bot.send_message(user_id, "💬 <b>Ответ поддержки WhaleUnion</b>")
            await bot.copy_message(user_id, admin_msg.chat.id, admin_msg.message_id)
    except TelegramForbiddenError:
        await admin_msg.reply("⛔️ Пользователь заблокировал бота — ответ не доставлен.")
        return
    except TelegramAPIError as e:
        log.error("Ошибка доставки ответа пользователю %s: %s", user_id, e)
        await admin_msg.reply(f"⚠️ Не удалось доставить ответ: <code>{escape(str(e))}</code>")
        return

    await admin_msg.reply(f"✅ Ответ отправлен пользователю <code>{user_id}</code>")


# ---------- Способ 1: кнопка «Ответить» ----------

@router.callback_query(AdminCB.filter(F.action == "reply"))
async def cb_admin_reply(call: CallbackQuery, callback_data: AdminCB, state: FSMContext) -> None:
    await state.set_state(AdminStates.waiting_reply)
    await state.update_data(target_user_id=callback_data.user_id)
    await call.message.answer(
        f"✍️ Напиши ответ для <code>{callback_data.user_id}</code> "
        "(текст или вложение):",
        reply_markup=admin_cancel_kb(),
    )
    await call.answer()


@router.callback_query(AdminCB.filter(F.action == "cancel"))
async def cb_admin_cancel(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await call.message.edit_text("Ответ отменён.")
    await call.answer()


@router.message(Command("cancel"), AdminStates.waiting_reply)
async def cmd_admin_cancel(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer("Ответ отменён.")


# Команды (/start, /menu) не считаем ответом — они уходят дальше по роутерам
@router.message(AdminStates.waiting_reply, ~F.text.startswith("/"))
async def admin_reply_from_state(message: Message, state: FSMContext, bot: Bot) -> None:
    data = await state.get_data()
    user_id = data.get("target_user_id")
    await state.clear()
    if not user_id:
        await message.answer("Не понял, кому отвечать. Нажми «Ответить» ещё раз.")
        return
    await deliver_reply(bot, message, user_id)


# ---------- Способ 2: reply на карточку обращения ----------

@router.message(F.reply_to_message, ~F.text.startswith("/"))
async def admin_reply_by_quote(message: Message, bot: Bot) -> None:
    user_id = await db.get_user_by_admin_message(message.reply_to_message.message_id)
    if user_id is None:
        await message.reply("🤷 Это сообщение не связано ни с одним обращением.")
        return
    await deliver_reply(bot, message, user_id)
