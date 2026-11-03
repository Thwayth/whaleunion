"""
Кошелёк пользователя: пополнение, вывод, история транзакций.

Сценарии:
  • 💳 Кошелёк (кнопка на главной или /wallet) — баланс реальных USDT.
  • ➕ Пополнить — сеть → сумма → точная сумма с «хвостом» и адрес.
    Зачисление автоматическое (deposit_watch.py), пользователю приходит уведомление.
  • ➖ Вывести — сеть → сумма → адрес → подтверждение. Сумма резервируется,
    заявка уходит админу (handlers/wallet_admin.py), он отмечает «выплачено» или «отклонить».
  • 📜 История — пополнения и выводы постранично; заявку на вывод можно отменить,
    пока её не обработали.
Заявки из Mini App (web_app_data) идут через те же функции.
"""
from __future__ import annotations

import json
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from html import escape

from aiogram import Bot, F, Router
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from config import config
from handlers.common import safe_edit
from keyboards.inline import (
    NET_SHORT, MenuCB, WalletCB, deposit_invoice_kb, history_kb,
    networks_kb, wallet_cancel_kb, wallet_kb, withdraw_confirm_kb, withdrawal_admin_kb,
)
from services import wallet
from services.paper_sync import ensure_paper_account, spot_holdings
from wu_api.db import CoreError

router = Router(name="wallet")
log = logging.getLogger(__name__)

PAGE = 8
_bot: Bot | None = None  # ставится в bot.py при старте — для уведомлений из API и проверщика


def set_bot(bot: Bot) -> None:
    global _bot
    _bot = bot


class WalletStates(StatesGroup):
    deposit_amount = State()
    withdraw_amount = State()
    withdraw_address = State()
    withdraw_confirm = State()


# ---------------------------------------------------------------- форматирование

try:
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo(os.getenv("DISPLAY_TZ", "Europe/Moscow"))
except Exception:  # нет tzdata в образе
    TZ = timezone(timedelta(hours=3))


def money(v) -> str:
    """Decimal → '1 234.50' (точные суммы с хвостом — без округления: '10.017')."""
    d = Decimal(v or 0)
    q = d.normalize()
    places = max(2, -q.as_tuple().exponent if q.as_tuple().exponent < 0 else 0)
    s = f"{d:,.{places}f}".replace(",", " ")
    return s


def when(ts) -> str:
    if isinstance(ts, str):
        ts = datetime.fromisoformat(ts)
    return ts.astimezone(TZ).strftime("%d.%m %H:%M")


def short(s: str | None, keep: int = 6) -> str:
    if not s:
        return "—"
    return s if len(s) <= keep * 2 + 1 else f"{s[:keep]}…{s[-keep:]}"


def who(user) -> str:
    name = escape(user.full_name or user.first_name or "user")
    uname = f"@{escape(user.username)}" if user.username else "без username"
    return f"{name} ({uname}) id:<code>{user.id}</code>"


STATUS = {
    ("deposit", "pending"): "⏳ ждём оплату",
    ("deposit", "credited"): "✅ зачислено",
    ("withdrawal", "pending"): "⏳ в обработке",
    ("withdrawal", "paid"): "✅ выплачено",
    ("withdrawal", "rejected"): "❌ отклонено, средства возвращены",
    ("withdrawal", "cancelled"): "↩️ отменено",
}


def render_wallet(b: dict, holdings: dict | None = None) -> str:
    lines = [
        "💳 <b>Внутренний кошелёк</b>",
        "",
        f"💵 <b>Доступно:</b> <code>{money(b['available'])}</code> USDT",
    ]
    if b.get("pending_out") and b["pending_out"] > 0:
        lines.append(f"⏳ <b>Выводы в обработке:</b> <code>{money(b['pending_out'])}</code> USDT")
    spot = holdings or {}
    if spot:
        lines.append("")
        lines.append("<b>Спот</b>")
        for asset in sorted(spot, key=lambda a: (str(a) != "USDT", str(a))):
            lines.append(f"• {escape(str(asset))}: <code>{money(spot[asset])}</code>")
    lines += [
        "",
        f"➕ Пополнено: <code>{money(b.get('deposited'))}</code> USDT",
        f"➖ Выведено: <code>{money(b.get('withdrawn'))}</code> USDT",
        "",
        "<i>Это счёт внутри биржи. Пополни любой монетой — на баланс зачислятся USDT. "
        "Маржа в открытых позициях и ордерах к выводу не входит.</i>",
    ]
    return "\n".join(lines)


async def wallet_text(tg_id: int) -> str:
    try:
        await ensure_paper_account(tg_id)
        b = await wallet.balance(tg_id)
        return render_wallet(b, await spot_holdings(tg_id))
    except Exception as e:
        if not isinstance(e, CoreError):
            log.exception("wallet balance")
        return f"💳 <b>Внутренний кошелёк</b>\n\n⚠️ {escape(_err(e))}"


async def _send(target: Message | CallbackQuery, text: str, kb) -> None:
    if isinstance(target, CallbackQuery):
        await safe_edit(target, text, kb)
    else:
        await target.answer(text, reply_markup=kb)


def render_history_item(it: dict) -> str:
    kind = it["kind"]
    status = STATUS.get((kind, it["status"]), it["status"])
    net = NET_SHORT.get(it["network"], it["network"])
    if kind == "deposit":
        head = f"➕ <b>+{money(it['amount'])} USDT</b> · {net}"
        if it.get("source") == "manual":
            head += " · вручную"
        extra = f"tx <code>{escape(short(it['tx_hash']))}</code>" if it.get("tx_hash") else ""
        if it["status"] == "pending" and it.get("expires_at"):
            extra = f"оплатить до {when(it['expires_at'])}"
    else:
        head = f"➖ <b>−{money(it['amount'])} USDT</b> · {net} · #{int(it['id'])}"
        parts = [f"на <code>{escape(short(it['address']))}</code>"]
        if it.get("fee") and Decimal(it["fee"]) > 0:
            parts.append(f"комиссия {money(it['fee'])}")
        if it.get("tx_hash"):
            parts.append(f"tx <code>{escape(short(it['tx_hash']))}</code>")
        if it.get("reason"):
            parts.append(f"причина: {escape(it['reason'])}")
        extra = " · ".join(parts)
    line = f"{head}\n   {when(it['ts'])} · {status}"
    if extra:
        line += f"\n   {extra}"
    return line


def _err(e: Exception) -> str:
    return e.message if isinstance(e, CoreError) else "Кошелёк временно недоступен, попробуй позже"


# ---------------------------------------------------------------- экран кошелька

async def show_wallet(target: Message | CallbackQuery, tg_id: int) -> None:
    await _send(target, await wallet_text(tg_id), wallet_kb())


@router.message(Command("wallet"))
async def cmd_wallet(message: Message, state: FSMContext) -> None:
    await state.clear()
    await show_wallet(message, message.from_user.id)


@router.callback_query(MenuCB.filter(F.action == "wallet"))
async def cb_wallet_from_menu(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await show_wallet(call, call.from_user.id)
    await call.answer()


@router.callback_query(WalletCB.filter(F.action == "home"))
async def cb_wallet_home(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await show_wallet(call, call.from_user.id)
    await call.answer()


# ---------------------------------------------------------------- пополнение

def render_invoice(dep: dict) -> str:
    return (
        "➕ <b>Пополнение</b>\n\n"
        f"Переведи <b>ровно <code>{money(dep['amount'])}</code> USDT</b> одной транзакцией.\n"
        f"Сеть: <b>{wallet.NETWORK_TITLES[dep['network']]}</b>\n"
        f"Адрес:\n<code>{dep['address']}</code>\n\n"
        f"⏱ Сумма закреплена за тобой до <b>{when(dep['expires_at'])}</b>.\n"
        "Копейки в конце — это твой код: по ним платёж зачисляется автоматически. "
        "Другая сумма или другая сеть не зачислятся сами — тогда пиши в поддержку.\n\n"
        "Как только перевод появится в блокчейне, я пришлю уведомление."
    )


async def _open_deposit(target: Message, tg_id: int, network: str, amount: Decimal) -> None:
    try:
        dep = await wallet.create_deposit(tg_id, network, amount)
    except Exception as e:
        if not isinstance(e, CoreError):
            log.exception("create_deposit")
        await target.answer(f"⚠️ {escape(_err(e))}", reply_markup=wallet_cancel_kb())
        return
    await target.answer(render_invoice(dep), reply_markup=deposit_invoice_kb(dep["id"]))


@router.callback_query(WalletCB.filter(F.action == "dep"))
async def cb_deposit(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await prompt_deposit(call)
    await call.answer()


@router.callback_query(WalletCB.filter(F.action == "dep_net"))
async def cb_deposit_net(call: CallbackQuery, callback_data: WalletCB, state: FSMContext) -> None:
    if callback_data.net not in wallet.AUTO_DEPOSIT_NETWORKS:
        await call.answer("Сеть недоступна", show_alert=True)
        return
    await state.set_state(WalletStates.deposit_amount)
    await state.update_data(net=callback_data.net)
    await safe_edit(
        call,
        f"➕ <b>Пополнение · {NET_SHORT[callback_data.net]}</b>\n\n"
        "Напиши сумму в USDT (от 1 до 100 000), например <code>50</code>.",
        wallet_cancel_kb(),
    )
    await call.answer()


@router.message(WalletStates.deposit_amount, F.text, ~F.text.startswith("/"))
async def on_deposit_amount(message: Message, state: FSMContext) -> None:
    amount = wallet.parse_amount(message.text)
    if amount is None:
        await message.answer("Не понял сумму. Напиши число, например <code>50</code>.", reply_markup=wallet_cancel_kb())
        return
    net = (await state.get_data()).get("net")
    await state.clear()
    await _open_deposit(message, message.from_user.id, net, amount)


@router.callback_query(WalletCB.filter(F.action == "dep_check"))
async def cb_deposit_check(call: CallbackQuery, callback_data: WalletCB) -> None:
    dep = await wallet.get_deposit(callback_data.id, call.from_user.id)
    if not dep:
        await call.answer("Заявка не найдена", show_alert=True)
        return
    if dep["status"] == "credited":
        await safe_edit(
            call,
            f"✅ <b>Пополнение зачислено</b>\n\n<code>{money(dep['amount'])}</code> USDT · "
            f"{NET_SHORT.get(dep['network'], dep['network'])}\ntx <code>{escape(short(dep['tx_hash'], 10))}</code>",
            wallet_cancel_kb(),
        )
        await call.answer("Зачислено ✅")
    elif dep["status"] == "pending":
        await call.answer("Перевод пока не найден. Проверка идёт автоматически каждые 30 секунд.", show_alert=True)
    elif dep["status"] == "expired":
        await call.answer(
            "Время заявки вышло. Если ты уже перевёл — платёж зачислится в течение суток "
            "автоматически, иначе напиши в поддержку.", show_alert=True)
    else:
        await call.answer("Заявка отменена", show_alert=True)


@router.callback_query(WalletCB.filter(F.action == "dep_cancel"))
async def cb_deposit_cancel(call: CallbackQuery, callback_data: WalletCB) -> None:
    try:
        await wallet.cancel_deposit(callback_data.id, call.from_user.id)
    except Exception as e:
        await call.answer(_err(e), show_alert=True)
        return
    await call.answer("Заявка отменена")
    await show_wallet(call, call.from_user.id)


@router.message(Command("deposit"))
async def cmd_deposit(message: Message, state: FSMContext) -> None:
    """Быстрый вариант: /deposit 50 trc20"""
    await state.clear()
    parts = (message.text or "").split()
    if len(parts) != 3:
        await message.answer("Формат: <code>/deposit 50 trc20</code>\nСети: trc20, bep20, erc20")
        return
    amount, net = wallet.parse_amount(parts[1]), parts[2].lower()
    if amount is None or net not in wallet.AUTO_DEPOSIT_NETWORKS:
        await message.answer("Не понял сумму или сеть. Пример: <code>/deposit 50 trc20</code>")
        return
    await _open_deposit(message, message.from_user.id, net, amount)


async def notify_deposit_credited(dep: dict) -> None:
    """Вызывается проверщиком (deposit_watch) после зачисления."""
    if not _bot:
        return
    try:
        await _bot.send_message(
            dep["telegram_id"],
            f"✅ <b>Пополнение зачислено</b>\n\n<b>+{money(dep['amount'])} USDT</b> · "
            f"{NET_SHORT.get(dep['network'], dep['network'])}\ntx <code>{escape(short(dep['tx_hash'], 10))}</code>\n\n"
            "Баланс — в разделе 💳 Кошелёк (/wallet).",
        )
    except TelegramAPIError as e:
        log.warning("Не удалось уведомить %s о пополнении: %s", dep["telegram_id"], e)
    if config.admin_id:
        await _bot.send_message(
            config.admin_id,
            f"💰 <b>Автозачисление #{dep['id']}</b>\nid:<code>{dep['telegram_id']}</code> "
            f"+{money(dep['amount'])} USDT · {NET_SHORT.get(dep['network'], dep['network'])}\n"
            f"tx <code>{escape(dep['tx_hash'] or '')}</code>",
        )


# ---------------------------------------------------------------- вывод

def render_withdraw_confirm(net: str, amount: Decimal, address: str) -> str:
    fee = wallet.RULES.fee(net)
    return (
        "➖ <b>Подтверди вывод</b>\n\n"
        f"Сеть: <b>{wallet.NETWORK_TITLES[net]}</b>\n"
        f"Адрес: <code>{escape(address)}</code>\n"
        f"Спишется: <b>{money(amount)} USDT</b>\n"
        f"Комиссия сети: {money(fee)} USDT\n"
        f"Ты получишь: <b>{money(amount - fee)} USDT</b>\n\n"
        "⚠️ Проверь адрес и сеть: перевод в блокчейне нельзя отменить."
    )


@router.callback_query(WalletCB.filter(F.action == "wd"))
async def cb_withdraw(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    if await prompt_withdraw(call):
        await call.answer()


@router.callback_query(WalletCB.filter(F.action == "wd_net"))
async def cb_withdraw_net(call: CallbackQuery, callback_data: WalletCB, state: FSMContext) -> None:
    net = callback_data.net
    if net not in wallet.WITHDRAW_NETWORKS:
        await call.answer("Сеть недоступна", show_alert=True)
        return
    b = await wallet.balance(call.from_user.id)
    await state.set_state(WalletStates.withdraw_amount)
    await state.update_data(net=net)
    fee = wallet.RULES.fee(net)
    await safe_edit(
        call,
        f"➖ <b>Вывод · {NET_SHORT[net]}</b>\n\n"
        f"Доступно: <code>{money(b['available'])}</code> USDT\n"
        f"Комиссия сети: {money(fee)} USDT\n\n"
        "Напиши сумму к списанию, например <code>25</code>, или <code>все</code>.",
        wallet_cancel_kb(),
    )
    await call.answer()


@router.message(WalletStates.withdraw_amount, F.text, ~F.text.startswith("/"))
async def on_withdraw_amount(message: Message, state: FSMContext) -> None:
    b = await wallet.balance(message.from_user.id)
    text = message.text.strip().lower()
    amount = b["available"] if text in ("все", "всё", "max", "all") else wallet.parse_amount(text)
    net = (await state.get_data()).get("net")
    if amount is None:
        await message.answer("Не понял сумму. Напиши число, например <code>25</code>.", reply_markup=wallet_cancel_kb())
        return
    amount = amount.quantize(Decimal("0.000001"))
    problem = None
    if amount < wallet.RULES.min_amount:
        problem = f"Минимальная сумма вывода — {money(wallet.RULES.min_amount)} USDT."
    elif amount > b["available"]:
        problem = f"Недостаточно средств: доступно {money(b['available'])} USDT."
    elif amount <= wallet.RULES.fee(net):
        problem = f"Сумма должна быть больше комиссии сети ({money(wallet.RULES.fee(net))} USDT)."
    if problem:
        await message.answer(f"⚠️ {problem}\nНапиши другую сумму.", reply_markup=wallet_cancel_kb())
        return
    await state.update_data(amount=str(amount))
    await state.set_state(WalletStates.withdraw_address)
    await message.answer(
        f"Отправь адрес кошелька в сети <b>{wallet.NETWORK_TITLES[net]}</b>.",
        reply_markup=wallet_cancel_kb(),
    )


@router.message(WalletStates.withdraw_address, F.text, ~F.text.startswith("/"))
async def on_withdraw_address(message: Message, state: FSMContext) -> None:
    data = await state.get_data()
    net, address = data.get("net"), message.text.strip()
    if not wallet.valid_address(net, address):
        await message.answer(
            f"⚠️ Это не похоже на адрес сети <b>{NET_SHORT[net]}</b>. Проверь и отправь ещё раз.",
            reply_markup=wallet_cancel_kb())
        return
    platform = (await wallet.configured_addresses()).get(net, "")
    if platform and address.lower() == platform.lower():
        await message.answer("⚠️ Это адрес платформы для пополнений. Укажи свой кошелёк.", reply_markup=wallet_cancel_kb())
        return
    # ключ создаётся один раз на подтверждение — двойное нажатие не создаст две заявки
    await state.update_data(address=address, key=f"bot:{message.from_user.id}:{uuid.uuid4().hex}")
    await state.set_state(WalletStates.withdraw_confirm)
    await message.answer(render_withdraw_confirm(net, Decimal(data["amount"]), address), reply_markup=withdraw_confirm_kb())


@router.callback_query(WalletStates.withdraw_confirm, WalletCB.filter(F.action == "wd_ok"))
async def cb_withdraw_confirm(call: CallbackQuery, state: FSMContext) -> None:
    data = await state.get_data()
    try:
        w = await wallet.request_withdrawal(
            call.from_user.id, data["key"], data["net"], Decimal(data["amount"]), data["address"])
    except Exception as e:
        if not isinstance(e, CoreError):
            log.exception("request_withdrawal")
        await state.clear()
        await safe_edit(call, f"⚠️ {escape(_err(e))}", wallet_cancel_kb())
        await call.answer()
        return
    await state.clear()
    await safe_edit(
        call,
        f"✅ <b>Заявка на вывод #{w['id']} создана</b>\n\n"
        f"<b>{money(w['amount'])} USDT</b> → <code>{escape(w['address'])}</code> ({NET_SHORT[w['network']]})\n\n"
        "Сумма зарезервирована. Пришлю уведомление, когда перевод будет отправлен. "
        "Пока заявка в обработке, её можно отменить в истории транзакций.",
        wallet_cancel_kb(),
    )
    await call.answer("Заявка создана")
    await notify_new_withdrawal(w, call.from_user)


@router.callback_query(WalletCB.filter(F.action == "wd_ok"))
async def cb_withdraw_confirm_stale(call: CallbackQuery) -> None:
    await call.answer("Эта заявка уже обработана или устарела", show_alert=True)


async def notify_new_withdrawal(w: dict, user=None) -> None:
    """Карточка заявки админу с кнопками «Выплачено» / «Отклонить»."""
    bot = _bot
    if not bot or not config.admin_id:
        log.error("Заявка на вывод #%s не доставлена админу: бот или ADMIN_ID не заданы", w["id"])
        return
    b = await wallet.balance(w["telegram_id"])
    whom = who(user) if user else f"id:<code>{w['telegram_id']}</code>"
    await bot.send_message(
        config.admin_id,
        f"➖ <b>Заявка на вывод #{w['id']}</b>\n{whom}\n\n"
        f"Сеть: <b>{wallet.NETWORK_TITLES[w['network']]}</b>\n"
        f"Адрес: <code>{escape(w['address'])}</code>\n"
        f"Списано: {money(w['amount'])} USDT · комиссия {money(w['fee'])}\n"
        f"<b>Отправить: {money(w['amount'] - w['fee'])} USDT</b>\n\n"
        f"Пополнено всего: {money(b['deposited'])} · выведено: {money(b['withdrawn'])}",
        reply_markup=withdrawal_admin_kb(w["id"]),
    )


# ---------------------------------------------------------------- история

async def show_history(target: Message | CallbackQuery, page: int = 0) -> None:
    tg = target.from_user.id
    page = max(0, page)
    try:
        h = await wallet.history(tg, PAGE, page * PAGE)
    except Exception as e:
        if not isinstance(e, CoreError):
            log.exception("wallet history")
        await _send(target, f"💳 <b>История</b>\n\n⚠️ {escape(_err(e))}", wallet_kb())
        return
    total, items = int(h["total"]), h["items"]
    if not items and page > 0:
        page = 0
        h = await wallet.history(tg, PAGE, 0)
        total, items = int(h["total"]), h["items"]
    if not items:
        text = "📜 <b>История транзакций</b>\n\nПока пусто. Пополни кошелёк — операции появятся здесь."
    else:
        pages = (total + PAGE - 1) // PAGE
        text = (
            f"📜 <b>История транзакций</b> · стр. {page + 1}/{pages}\n\n"
            + "\n\n".join(render_history_item(it) for it in items)
        )
    cancellable = [int(it["id"]) for it in items if it["kind"] == "withdrawal" and it["status"] == "pending"]
    await _send(target, text, history_kb(page, page > 0, (page + 1) * PAGE < total, cancellable))


async def prompt_deposit(target: Message | CallbackQuery) -> None:
    await _send(
        target,
        "➕ <b>Пополнение</b>\n\nВыбери сеть, из которой будешь переводить.\n"
        "<i>Комиссию сети платит отправитель. Если подключён NOWPayments — в Mini App можно платить любой монетой, сюда придёт XMR.</i>",
        networks_kb("dep_net", wallet.AUTO_DEPOSIT_NETWORKS),
    )


async def prompt_withdraw(target: Message | CallbackQuery) -> bool:
    if not config.admin_id:
        if isinstance(target, CallbackQuery):
            await target.answer("Вывод временно недоступен", show_alert=True)
        else:
            await target.answer("⚠️ Вывод временно недоступен.")
        return False
    try:
        b = await wallet.balance(target.from_user.id)
    except Exception as e:
        if isinstance(target, CallbackQuery):
            await target.answer(_err(e), show_alert=True)
        else:
            await target.answer(f"⚠️ {escape(_err(e))}")
        return False
    if b["available"] < wallet.RULES.min_amount:
        msg = (
            f"Доступно {money(b['available'])} USDT. Минимум вывода — "
            f"{money(wallet.RULES.min_amount)} USDT."
        )
        if isinstance(target, CallbackQuery):
            await target.answer(msg, show_alert=True)
        else:
            await target.answer(f"⚠️ {msg}")
        return False
    await _send(
        target,
        f"➖ <b>Вывод USDT</b>\n\nДоступно: <code>{money(b['available'])}</code> USDT\n"
        f"Минимум: {money(wallet.RULES.min_amount)} USDT\n\nВыбери сеть получателя.",
        networks_kb("wd_net", wallet.WITHDRAW_NETWORKS),
    )
    return True


@router.callback_query(WalletCB.filter(F.action == "hist"))
async def cb_history(call: CallbackQuery, callback_data: WalletCB, state: FSMContext) -> None:
    await state.clear()
    await show_history(call, callback_data.page)
    await call.answer()


@router.callback_query(WalletCB.filter(F.action == "wd_cancel"))
async def cb_withdraw_cancel(call: CallbackQuery, callback_data: WalletCB) -> None:
    try:
        w = await wallet.cancel_withdrawal(callback_data.id, call.from_user.id)
    except Exception as e:
        await call.answer(_err(e), show_alert=True)
        return
    await call.answer(f"Вывод #{w['id']} отменён, {money(w['amount'])} USDT вернулись на баланс", show_alert=True)
    await show_history(call, callback_data.page)
    await notify_withdrawal_cancelled(w)


async def notify_manual_deposit_claim(tg_id: int, network: str, tx: str, address: str) -> None:
    """Пользователь прислал TXID в сети без автопроверки (BTC, Solana) — админ зачисляет вручную."""
    bot = _bot
    if not bot or not config.admin_id:
        log.error("Заявка на ручное зачисление (%s, tx %s) не доставлена админу: бот или ADMIN_ID не заданы", network, tx)
        return
    await bot.send_message(
        config.admin_id,
        f"💰 <b>Пополнение {NET_SHORT.get(network, network)} — проверь и зачисли</b>\n"
        f"Пользователь id:<code>{tg_id}</code>\n"
        f"Адрес казны: <code>{escape(address or '—')}</code>\n"
        f"TXID: <code>{escape(tx)}</code>\n\n"
        f"Сумму укажи в USDT по курсу:\n<code>/credit {tg_id} СУММА {network} {escape(tx)}</code>",
    )


async def notify_withdrawal_cancelled(w: dict) -> None:
    if config.admin_id and _bot:
        await _bot.send_message(
            config.admin_id, f"↩️ Пользователь <code>{w['telegram_id']}</code> отменил вывод #{w['id']} — не отправляй его.")


# ---------------------------------------------------------------- Mini App

@router.message(F.web_app_data)
async def on_webapp_data(message: Message) -> None:
    try:
        payload = json.loads(message.web_app_data.data)
    except json.JSONDecodeError:
        return
    kind = payload.get("type")
    if kind == "withdraw":
        net = str(payload.get("network", "")).lower()
        amount = wallet.parse_amount(str(payload.get("amount", "")))
        address = str(payload.get("address", "")).strip()
        if amount is None:
            await message.answer("⚠️ Неверная сумма вывода.")
            return
        try:
            w = await wallet.request_withdrawal(
                message.from_user.id, f"tma:{message.from_user.id}:{message.message_id}",
                net, amount.quantize(Decimal("0.000001")), address)
        except Exception as e:
            await message.answer(f"⚠️ {escape(_err(e))}")
            return
        await message.answer(f"✅ Заявка на вывод #{w['id']} создана: {money(w['amount'])} USDT. Статус — в /wallet → История.")
        await notify_new_withdrawal(w, message.from_user)
        return
    if kind == "deposit_claim" and config.admin_id:
        await message.bot.send_message(
            config.admin_id,
            "<b>Пользователь сообщает о пополнении</b>\n"
            f"{who(message.from_user)}\n"
            f"Сеть: <code>{escape(str(payload.get('network', '')))}</code>\n"
            f"Адрес: <code>{escape(str(payload.get('address', '')))}</code>\n\n"
            f"Если перевод не зачислился сам: <code>/credit {message.from_user.id} СУММА СЕТЬ TX</code>",
        )
        await message.answer("Заявка на проверку пополнения отправлена.")


@router.message(F.text.startswith("Оплатил USDT"))
async def on_paid_text(message: Message) -> None:
    if not config.admin_id:
        await message.answer("Поддержка временно недоступна.")
        return
    await message.bot.send_message(
        config.admin_id,
        "<b>Пользователь сообщает об оплате</b>\n"
        f"{who(message.from_user)}\n"
        f"<pre>{escape(message.text)}</pre>\n\n"
        f"Если перевод не зачислился сам: <code>/credit {message.from_user.id} СУММА СЕТЬ TX</code>",
    )
    await message.answer("Сообщение отправлено. Перевод с точной суммой зачисляется автоматически, остальные — после проверки.")
