from aiogram import Router

from handlers import admin, audit, start, support, wallet
from handlers.errors import fallback_router


def get_routers() -> list[Router]:
    """
    Порядок важен:
      1. admin    — ответы админа должны перехватываться раньше всего
      2. start    — команды /start, /menu и навигация
      3. support  — диалог пользователя с поддержкой (FSM)
      4. fallback — всё, что не обработали выше
    """
    return [audit.router, admin.router, start.router, support.router, wallet.router, fallback_router]
