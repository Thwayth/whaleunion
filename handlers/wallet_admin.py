"""
Кошелёк — сторона админа (только ADMIN_ID).

  • Под заявкой на вывод: ✅ Выплачено → бот спросит tx hash (или «-») → пользователь
    получает уведомление;  ❌ Отклонить → бот спросит причину (или «-») → средства
    возвращаются на баланс пользователя.
  • /withdrawals — список заявок в обработке.
  • /credit USER_ID СУММА [СЕТЬ] [TX] [комментарий] — ручное зачисление (перевод без
    «хвоста», Solana, ошибка сети). Одна tx не зачислится дважды.
  • /wallet_of USER_ID — баланс и последние операции пользователя.
"""
from __future__ import annotations

import logging
from html import escape

from aiogram import Bot, F, Router
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from config import ADMIN_ID
from handlers.wallet import money, render_history_item, render_wallet, short
from keyboards.inline import NET_SHORT, WdAdminCB, admin_cancel_kb, withdrawal_admin_kb
from services import wallet
from wu_api.db import CoreError

router = Router(name="wallet_admin")
router.message.filter(F.from_user.id == ADMIN_ID)
router.callback_query.filter(F.from_user.id == ADMIN_ID)
log = logging.getLogger(__name__)


class WdAdminStates(StatesGroup):
    paid_tx = State()
    reject_reason = State()


def _err(e: Exception) -> str:
    return e.message if isinstance(e, CoreError) else f"Ошибка: {type(e).__name__}"


@router.callback_query(WdAdminCB.filter())
async def cb_decide(call: CallbackQuery, callback_data: WdAdminCB, state: FSMContext) -> None:
    w = await wallet.get_withdrawal(callback_data.id)
    if not w:
        await call.answer("Заявка не найдена", show_alert=True)
        return
    if w["status"] != "pending":
        await call.answer(f"Заявка уже: {w['status']}", show_alert=True)
        return
    await state.update_data(wid=w["id"], card_chat=call.message.chat.id, card_msg=call.message.message_id)
    if callback_data.action == "paid":
        await state.set_state(WdAdminStates.paid_tx)
        await call.message.answer(
            f"✅ Вывод #{w['id']}: отправь <b>{money(w['amount'] - w['fee'])} USDT</b> "
            f"({NET_SHORT[w['network']]}) на\n<code>{escape(w['address'])}</code>\n\n"
            "Потом пришли hash транзакции (или «-», если без hash).",
            reply_markup=admin_cancel_kb(),
        )
    else:
        await state.set_state(WdAdminStates.reject_reason)
        await call.message.answer(
            f"❌ Вывод #{w['id']}: напиши причину для пользователя (или «-»).",
            reply_markup=admin_cancel_kb(),
        )
    await call.answer()


async def _finish(message: Message, state: FSMContext, bot: Bot, status: str) -> None:
    data = await state.get_data()
    await state.clear()
    text = (message.text or "").strip()
    value = None if text in ("-", "—", "") else text
    try:
        w = await wallet.decide_withdrawal(
            data["wid"], status,
            value if status == "paid" else None,
            value if status == "rejected" else None,
            message.from_user.id)
    except Exception as e:
        await message.answer(f"⚠️ {escape(_err(e))}")
        return

    from decimal import Decimal
    from services.paper_sync import credit_usdt

    amount = Decimal(str(w["amount"]))
    # При создании заявки USDT уже зарезервированы (withdraw:hold). Paid — без повторного списания.
    if status == "rejected":
        await credit_usdt(int(w["telegram_id"]), amount, f"withdraw:release:{w['id']}")

    # Пользователю
    if status == "paid":
        user_text = (
            f"✅ <b>Вывод #{w['id']} отправлен</b>\n\n"
            f"<b>{money(w['amount'] - w['fee'])} USDT</b> · {NET_SHORT[w['network']]}\n"
            f"на <code>{escape(w['address'])}</code>"
            + (f"\ntx <code>{escape(w['tx_hash'])}</code>" if w["tx_hash"] else "")
        )
    else:
        user_text = (
            f"❌ <b>Вывод #{w['id']} отклонён</b>\n\n"
            f"{money(w['amount'])} USDT вернулись на баланс кошелька."
            + (f"\nПричина: {escape(w['reason'])}" if w["reason"] else "")
        )
    try:
        await bot.send_message(w["telegram_id"], user_text)
        delivered = "пользователь уведомлён"
    except TelegramAPIError as e:
        delivered = f"уведомить пользователя не удалось: {escape(str(e))}"

    mark = "✅ ВЫПЛАЧЕНО" if status == "paid" else "❌ ОТКЛОНЕНО"
    await message.answer(f"{mark} · вывод #{w['id']} · {delivered}")
    # Снимаем кнопки с карточки, чтобы не нажать повторно
    try:
        await bot.edit_message_reply_markup(chat_id=data["card_chat"], message_id=data["card_msg"], reply_markup=None)
    except TelegramAPIError:
        pass


@router.message(WdAdminStates.paid_tx, F.text, ~F.text.startswith("/"))
async def on_paid_tx(message: Message, state: FSMContext, bot: Bot) -> None:
    await _finish(message, state, bot, "paid")


@router.message(WdAdminStates.reject_reason, F.text, ~F.text.startswith("/"))
async def on_reject_reason(message: Message, state: FSMContext, bot: Bot) -> None:
    await _finish(message, state, bot, "rejected")


@router.message(Command("withdrawals"))
async def cmd_withdrawals(message: Message) -> None:
    rows = await wallet.pending_withdrawals()
    if not rows:
        await message.answer("Заявок на вывод в обработке нет 👌")
        return
    await message.answer(f"⏳ Заявок в обработке: <b>{len(rows)}</b>")
    for w in rows:
        await message.answer(
            f"➖ <b>#{w['id']}</b> · id:<code>{w['telegram_id']}</code>\n"
            f"{money(w['amount'])} USDT (отправить {money(w['amount'] - w['fee'])}) · {NET_SHORT[w['network']]}\n"
            f"<code>{escape(w['address'])}</code>",
            reply_markup=withdrawal_admin_kb(w["id"]),
        )


@router.message(Command("credit"))
async def cmd_credit(message: Message, bot: Bot) -> None:
    parts = (message.text or "").split(maxsplit=5)
    usage = (
        "Формат: <code>/credit USER_ID СУММА [СЕТЬ] [TX] [комментарий]</code>\n"
        "Пример: <code>/credit 123456789 50 trc20 a1b2c3… перевод без хвоста</code>"
    )
    if len(parts) < 3 or not parts[1].isdigit():
        await message.answer(usage)
        return
    amount = wallet.parse_amount(parts[2])
    net = parts[3].lower() if len(parts) > 3 else "trc20"
    tx = parts[4] if len(parts) > 4 and parts[4] not in ("-", "—") else None
    note = parts[5] if len(parts) > 5 else None
    if amount is None or net not in wallet.NETWORK_TITLES:
        await message.answer(usage)
        return
    try:
        dep = await wallet.manual_credit(int(parts[1]), amount, net, tx, note, message.from_user.id)
    except Exception as e:
        await message.answer(f"⚠️ {escape(_err(e))}")
        return
    from services.paper_sync import credit_usdt

    await credit_usdt(int(dep["telegram_id"]), amount, f"deposit:{dep['id']}")
    try:
        await bot.send_message(
            dep["telegram_id"],
            f"✅ <b>Пополнение зачислено</b>\n\n<b>+{money(dep['amount'])} USDT</b> · {NET_SHORT[net]}\n"
            "Сумма доступна на главном балансе и в торговле.",
        )
        delivered = "пользователь уведомлён"
    except TelegramAPIError as e:
        delivered = f"уведомить не удалось: {escape(str(e))}"
    await message.answer(
        f"✅ Зачислено #{dep['id']}: +{money(dep['amount'])} USDT → <code>{dep['telegram_id']}</code> "
        f"({NET_SHORT[net]}, tx {escape(short(tx))}) · {delivered}")


@router.message(Command("wallets"))
async def cmd_wallets(message: Message) -> None:
    status = await wallet.treasury_status()
    src_label = {"db": "админка", "env": ".env", "default": "по умолчанию", "missing": "не задан"}
    lines = []
    for n in status["networks"]:
        addr = n["address"] or "—"
        src = src_label.get(n["source"], n["source"])
        lines.append(
            f"<b>{NET_SHORT.get(n['network'], n['network'])}</b> · {src}\n<code>{escape(addr)}</code>"
        )
    hint = (
        "Пополнения принимаются на эти адреса."
        if status["ready"]
        else "Задайте хотя бы TRC20 / BEP20 / ERC20: /setwallet trc20 T…"
    )
    await message.answer("💼 <b>Кошельки пополнения</b>\n\n" + "\n\n".join(lines) + f"\n\n{hint}")


@router.message(Command("setwallet"))
async def cmd_setwallet(message: Message) -> None:
    parts = (message.text or "").split(maxsplit=2)
    usage = (
        "Формат: <code>/setwallet СЕТЬ АДРЕС</code>\n"
        "Сети: trc20, bep20, erc20, sol, btc\n"
        "Пример: <code>/setwallet trc20 TYourTronUsdtAddress</code>"
    )
    if len(parts) < 3:
        await message.answer(usage)
        return
    net, addr = parts[1].lower(), parts[2].strip()
    try:
        await wallet.set_treasury(net, addr, message.from_user.id)
    except Exception as e:
        await message.answer(f"⚠️ {escape(_err(e))}")
        return
    await message.answer(
        f"✅ {NET_SHORT.get(net, net)}: <code>{escape(addr)}</code>\n"
        "Пользователи увидят этот адрес при пополнении."
    )


@router.message(Command("wallet_of"))
async def cmd_wallet_of(message: Message) -> None:
    parts = (message.text or "").split()
    if len(parts) != 2 or not parts[1].isdigit():
        await message.answer("Формат: <code>/wallet_of USER_ID</code>")
        return
    tg = int(parts[1])
    b = await wallet.balance(tg)
    h = await wallet.history(tg, 10, 0)
    items = "\n\n".join(render_history_item(it) for it in h["items"]) or "операций нет"
    await message.answer(f"👤 <code>{tg}</code>\n\n{render_wallet(b)}\n\n<b>Последние операции</b>\n\n{items}")
