"""
Глобальная обработка ошибок и «прочие» сообщения.
"""
import logging

from aiogram import Router
from aiogram.types import CallbackQuery, ErrorEvent, Message

from keyboards.inline import back_kb

log = logging.getLogger(__name__)


async def global_error_handler(event: ErrorEvent) -> bool:
    """
    Регистрируется на Dispatcher (dp.errors.register) в bot.py,
    поэтому ловит ошибки из ВСЕХ роутеров.
    Ловит любое необработанное исключение в хендлерах:
    пишет в лог с трейсбеком и вежливо отвечает пользователю.
    """
    log.exception("Ошибка при обработке апдейта %s", event.update.update_id, exc_info=event.exception)

    update = event.update
    try:
        if update.callback_query:
            await update.callback_query.answer("⚠️ Что-то пошло не так, попробуй ещё раз", show_alert=True)
        elif update.message:
            await update.message.answer(
                "⚠️ Произошла ошибка. Мы уже разбираемся.", reply_markup=back_kb()
            )
    except Exception:  # не даём обработчику ошибок самому упасть
        log.exception("Не удалось уведомить пользователя об ошибке")
    return True  # ошибка обработана


# Роутер-«ловушка»: подключается последним
fallback_router = Router(name="fallback")


@fallback_router.message()
async def unknown_message(message: Message) -> None:
    await message.answer(
        "Я понимаю только кнопки меню 🙂\nНажми /menu, чтобы открыть главную.",
        reply_markup=back_kb(),
    )


@fallback_router.callback_query()
async def unknown_callback(call: CallbackQuery) -> None:
    # Например, кнопка из старой версии бота
    await call.answer("Кнопка устарела — открой /menu", show_alert=True)
