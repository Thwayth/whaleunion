from aiogram import Router

from handlers import admin, audit, start, support, wallet, wallet_admin
from handlers.errors import fallback_router


def get_routers() -> list[Router]:
    """
    Порядок важен:
      1. wallet_admin — решения админа по выводам и /credit (раньше admin: его
                        reply-перехват не должен съедать hash транзакции)
      2. admin    — ответы админа в поддержке
      3. start    — команды /start, /menu и навигация
      4. support  — диалог пользователя с поддержкой (FSM)
      5. wallet   — кошелёк: пополнение, вывод, история
      6. fallback — всё, что не обработали выше
    """
    return [audit.router, wallet_admin.router, admin.router, start.router, support.router, wallet.router, fallback_router]
