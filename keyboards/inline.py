"""
Inline-клавиатуры WhaleUnion.
"""
from aiogram.filters.callback_data import CallbackData
from aiogram.types import InlineKeyboardMarkup, KeyboardButton, ReplyKeyboardMarkup, WebAppInfo
from aiogram.utils.keyboard import InlineKeyboardBuilder

from config import config


class MenuCB(CallbackData, prefix="menu"):
    action: str


class AdminCB(CallbackData, prefix="adm"):
    action: str
    user_id: int


class WalletCB(CallbackData, prefix="wal"):
    action: str
    net: str = ""
    id: int = 0
    page: int = 0


class WdAdminCB(CallbackData, prefix="wda"):
    action: str
    id: int


WALLET_BTN = "💳 Кошелёк"
DEPOSIT_BTN = "➕ Пополнить"
WITHDRAW_BTN = "➖ Вывести"
HISTORY_BTN = "📜 История"
SUPPORT_BTN = "💬 Поддержка"
MENU_BTN = "🏠 Меню"

REPLY_MENU_TEXTS = frozenset({WALLET_BTN, DEPOSIT_BTN, WITHDRAW_BTN, HISTORY_BTN, SUPPORT_BTN, MENU_BTN})


def main_reply_kb() -> ReplyKeyboardMarkup:
    """Постоянная клавиатура внизу чата — внутренний кошелёк всегда на виду."""
    row1 = [KeyboardButton(text=WALLET_BTN)]
    if config.webapp_url:
        row1.append(KeyboardButton(text="🐋 Терминал", web_app=WebAppInfo(url=config.webapp_url)))
    return ReplyKeyboardMarkup(
        keyboard=[
            row1,
            [KeyboardButton(text=DEPOSIT_BTN), KeyboardButton(text=WITHDRAW_BTN)],
            [KeyboardButton(text=HISTORY_BTN), KeyboardButton(text=SUPPORT_BTN)],
        ],
        resize_keyboard=True,
        is_persistent=True,
        input_field_placeholder="Кошелёк внутри биржи",
    )


def main_menu_kb(bot_running: bool = False) -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    if config.webapp_url:
        kb.button(text="🐋 Открыть терминал", web_app=WebAppInfo(url=config.webapp_url))
    kb.button(text="💳 Кошелёк", callback_data=MenuCB(action="wallet"))
    kb.button(text="➕ Пополнить", callback_data=WalletCB(action="dep"))
    kb.button(text="➖ Вывести", callback_data=WalletCB(action="wd"))
    kb.button(text="📜 История", callback_data=WalletCB(action="hist"))
    kb.button(text="❓ О проекте", callback_data=MenuCB(action="about"))
    kb.button(text="💬 Поддержка", callback_data=MenuCB(action="support"))
    kb.adjust(1, 2, 2, 2)
    return kb.as_markup()


def back_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="⬅️ На главную", callback_data=MenuCB(action="home"))
    return kb.as_markup()


def section_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="💬 Поддержка", callback_data=MenuCB(action="support"))
    kb.button(text="⬅️ На главную", callback_data=MenuCB(action="home"))
    kb.adjust(2)
    return kb.as_markup()


def cancel_support_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✖️ Отмена", callback_data=MenuCB(action="home"))
    return kb.as_markup()


def admin_reply_kb(user_id: int) -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✍️ Ответить", callback_data=AdminCB(action="reply", user_id=user_id))
    return kb.as_markup()


def admin_cancel_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✖️ Отмена", callback_data=AdminCB(action="cancel", user_id=0))
    return kb.as_markup()


NET_SHORT = {"trc20": "TRC20", "bep20": "BEP20", "erc20": "ERC20", "sol": "Solana", "btc": "BTC", "gateway": "XMR"}


def wallet_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="➕ Пополнить", callback_data=WalletCB(action="dep"))
    kb.button(text="➖ Вывести", callback_data=WalletCB(action="wd"))
    kb.button(text="📜 История транзакций", callback_data=WalletCB(action="hist"))
    kb.button(text="🔄 Обновить", callback_data=WalletCB(action="home"))
    kb.button(text="⬅️ На главную", callback_data=MenuCB(action="home"))
    kb.adjust(2, 1, 1, 1)
    return kb.as_markup()


def networks_kb(action: str, networks) -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    for net in networks:
        kb.button(text=NET_SHORT.get(net, net), callback_data=WalletCB(action=action, net=net))
    kb.button(text="⬅️ Назад", callback_data=WalletCB(action="home"))
    kb.adjust(len(networks), 1)
    return kb.as_markup()


def wallet_cancel_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✖️ Отмена", callback_data=WalletCB(action="home"))
    return kb.as_markup()


def deposit_invoice_kb(deposit_id: int) -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="🔄 Проверить оплату", callback_data=WalletCB(action="dep_check", id=deposit_id))
    kb.button(text="✖️ Отменить заявку", callback_data=WalletCB(action="dep_cancel", id=deposit_id))
    kb.button(text="💳 В кошелёк", callback_data=WalletCB(action="home"))
    kb.adjust(1, 2)
    return kb.as_markup()


def withdraw_confirm_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✅ Подтвердить вывод", callback_data=WalletCB(action="wd_ok"))
    kb.button(text="✖️ Отмена", callback_data=WalletCB(action="home"))
    kb.adjust(1)
    return kb.as_markup()


def history_kb(page: int, has_prev: bool, has_next: bool, cancellable: list[int]) -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    sizes = []
    for wid in cancellable:
        kb.button(text=f"✖️ Отменить вывод #{wid}", callback_data=WalletCB(action="wd_cancel", id=wid, page=page))
        sizes.append(1)
    nav = 0
    if has_prev:
        kb.button(text="◀️ Новее", callback_data=WalletCB(action="hist", page=page - 1))
        nav += 1
    if has_next:
        kb.button(text="Старее ▶️", callback_data=WalletCB(action="hist", page=page + 1))
        nav += 1
    if nav:
        sizes.append(nav)
    kb.button(text="💳 В кошелёк", callback_data=WalletCB(action="home"))
    sizes.append(1)
    kb.adjust(*sizes)
    return kb.as_markup()


def withdrawal_admin_kb(withdrawal_id: int) -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✅ Выплачено", callback_data=WdAdminCB(action="paid", id=withdrawal_id))
    kb.button(text="❌ Отклонить", callback_data=WdAdminCB(action="reject", id=withdrawal_id))
    kb.adjust(2)
    return kb.as_markup()
