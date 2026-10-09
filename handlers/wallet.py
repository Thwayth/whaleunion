"""Заявки из Mini App: депозит и вывод приходят админу."""
import json
from html import escape

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import Message

from config import config
from deposit_watch import create_invoice

router = Router(name="wallet")


def _who(user) -> str:
    name = escape(user.full_name or user.first_name or "user")
    uname = f"@{escape(user.username)}" if user.username else "без username"
    return f"{name} ({uname}) id:<code>{user.id}</code>"


@router.message(lambda m: bool(getattr(m, "web_app_data", None)))
async def on_webapp_data(message: Message) -> None:
    raw = message.web_app_data.data
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        return
    admin = getattr(config, "admin_id", None)
    if not admin:
        await message.answer("Админ не задан, заявка не доставлена.")
        return
    kind = payload.get("type")
    who = _who(message.from_user)
    if kind == "deposit_claim":
        text = (
            "<b>Заявка на депозит</b>\n"
            f"{who}\n"
            f"Сеть: <code>{escape(str(payload.get('network', '')))}</code>\n"
            f"Адрес: <code>{escape(str(payload.get('address', '')))}</code>"
        )
        await message.bot.send_message(admin, text)
        await message.answer("Заявка на проверку депозита отправлена.")
        return
    if kind == "withdraw":
        text = (
            "<b>Заявка на вывод</b>\n"
            f"{who}\n"
            f"Сеть: <code>{escape(str(payload.get('network', '')))}</code>\n"
            f"Сумма: <code>{escape(str(payload.get('amount', '')))}</code> USDT\n"
            f"Адрес: <code>{escape(str(payload.get('address', '')))}</code>"
        )
        await message.bot.send_message(admin, text)
        await message.answer("Заявка на вывод отправлена администратору.")


@router.message(F.text.startswith("Оплатил USDT"))
async def on_paid_text(message: Message) -> None:
    admin = getattr(config, "admin_id", None)
    if not admin:
        await message.answer("Админ не задан, заявка не доставлена.")
        return
    await message.bot.send_message(
        admin,
        "<b>Заявка на депозит</b>\n"
        f"{_who(message.from_user)}\n"
        f"<pre>{escape(message.text)}</pre>\n\n"
        f"После проверки tx: /credit {message.from_user.id} СУММА",
    )
    await message.answer("Заявка отправлена. Баланс появится после проверки перевода.")


@router.message(Command("deposit"))
async def cmd_deposit(message: Message) -> None:
    parts = (message.text or "").split()
    if len(parts) != 3:
        await message.answer("Формат: /deposit 10 bep20\nСети: bep20, erc20, trc20")
        return
    try:
        amount = float(parts[1].replace(",", "."))
        invoice = create_invoice(message.from_user.id, parts[2].lower(), amount)
    except Exception:
        await message.answer("Не понял сумму или сеть. Пример: /deposit 10 trc20")
        return
    await message.answer(
        "Переведи ровно <b>%s USDT</b> одной транзакцией.\n"
        "Сеть: <code>%s</code>\nАдрес:\n<code>%s</code>\n\n"
        "Хвост суммы закреплён за тобой на 60 минут. Другая сумма не зачислится."
        % (invoice["amount"], invoice["network"], invoice["address"])
    )
