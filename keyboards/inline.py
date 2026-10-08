"""
Inline-клавиатуры WhaleUnion.
Все callback'и построены на CallbackData-фабриках — без «магических строк».
"""
from aiogram.filters.callback_data import CallbackData
from aiogram.types import InlineKeyboardMarkup, WebAppInfo
from aiogram.utils.keyboard import InlineKeyboardBuilder

from config import config


class MenuCB(CallbackData, prefix="menu"):
    """Навигация по разделам: home, refresh, launch, stop, strategies, settings, support."""
    action: str


class AdminCB(CallbackData, prefix="adm"):
    """Кнопки в чате админа (ответ конкретному пользователю)."""
    action: str
    user_id: int


def main_menu_kb(bot_running: bool = False) -> InlineKeyboardMarkup:
    """Главная страница с балансом."""
    kb = InlineKeyboardBuilder()
    sizes = []
    # Кнопка Mini App — первой строкой, если адрес задан
    if config.webapp_url:
        kb.button(text="📱 Открыть терминал", web_app=WebAppInfo(url=config.webapp_url))
        sizes.append(1)
    kb.button(text="🔄 Обновить баланс", callback_data=MenuCB(action="refresh"))

    if bot_running:
        kb.button(text="⏹ Остановить WhaleUnion", callback_data=MenuCB(action="stop"))
    else:
        kb.button(text="🚀 Запустить WhaleUnion", callback_data=MenuCB(action="launch"))

    kb.button(text="📊 Мои стратегии", callback_data=MenuCB(action="strategies"))
    kb.button(text="⚙️ Настройки", callback_data=MenuCB(action="settings"))
    kb.button(text="💬 Связаться с поддержкой", callback_data=MenuCB(action="support"))
    # Раскладка: [терминал] / 1 / 1 / 2 / 1
    kb.adjust(*sizes, 1, 1, 2, 1)
    return kb.as_markup()


def back_kb() -> InlineKeyboardMarkup:
    """Одна кнопка «Назад» на главную."""
    kb = InlineKeyboardBuilder()
    kb.button(text="⬅️ На главную", callback_data=MenuCB(action="home"))
    return kb.as_markup()


def section_kb() -> InlineKeyboardMarkup:
    """Для разделов-заглушек: назад + поддержка."""
    kb = InlineKeyboardBuilder()
    kb.button(text="💬 Поддержка", callback_data=MenuCB(action="support"))
    kb.button(text="⬅️ На главную", callback_data=MenuCB(action="home"))
    kb.adjust(2)
    return kb.as_markup()


def cancel_support_kb() -> InlineKeyboardMarkup:
    """Пока пользователь пишет в поддержку."""
    kb = InlineKeyboardBuilder()
    kb.button(text="✖️ Отмена", callback_data=MenuCB(action="home"))
    return kb.as_markup()


def admin_reply_kb(user_id: int) -> InlineKeyboardMarkup:
    """Кнопка у админа под обращением."""
    kb = InlineKeyboardBuilder()
    kb.button(text="✍️ Ответить", callback_data=AdminCB(action="reply", user_id=user_id))
    return kb.as_markup()


def admin_cancel_kb() -> InlineKeyboardMarkup:
    kb = InlineKeyboardBuilder()
    kb.button(text="✖️ Отмена", callback_data=AdminCB(action="cancel", user_id=0))
    return kb.as_markup()
