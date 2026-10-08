"""Заявки из Mini App: депозит и вывод приходят админу."""
import json
from html import escape

from aiogram import Router
from aiogram.types import Message

from config import config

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
