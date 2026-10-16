"""
Проверка Telegram Mini App initData — только на сервере.

Алгоритм (документация Telegram Mini Apps, метод с токеном бота):
  data_check_string = все пары key=value, кроме `hash`, отсортированные по ключу, через \\n
  secret_key        = HMAC_SHA256(key="WebAppData", msg=bot_token)           (сырые байты)
  hash              = hex(HMAC_SHA256(key=secret_key, msg=data_check_string))
Плюс проверка свежести по auth_date. Telegram ID берётся ТОЛЬКО из проверенных данных.
"""
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl


class AuthError(Exception):
    """initData отсутствует, подделана или устарела."""


@dataclass(frozen=True)
class TelegramUser:
    id: int
    username: str | None
    first_name: str | None


def _secret_key(bot_token: str) -> bytes:
    return hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()


def sign_init_data(fields: dict[str, str], bot_token: str) -> str:
    """Подписать initData (нужно для тестов и локальной отладки с тестовым токеном)."""
    from urllib.parse import urlencode

    dcs = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    digest = hmac.new(_secret_key(bot_token), dcs.encode(), hashlib.sha256).hexdigest()
    return urlencode({**fields, "hash": digest})


def verify_init_data(init_data: str, bot_token: str, max_age: int = 86400, now: float | None = None) -> TelegramUser:
    if not bot_token:
        raise AuthError("server misconfigured: no bot token")
    if not init_data or len(init_data) > 8192:
        raise AuthError("missing initData")

    try:
        pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=True)
    except ValueError as e:
        raise AuthError("malformed initData") from e

    data: dict[str, str] = {}
    for k, v in pairs:
        if k in data:
            raise AuthError("duplicate key in initData")
        data[k] = v

    received = data.pop("hash", None)
    if not received:
        raise AuthError("hash missing")

    dcs = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    expected = hmac.new(_secret_key(bot_token), dcs.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received):
        raise AuthError("bad signature")

    try:
        auth_date = int(data.get("auth_date", "0"))
    except ValueError as e:
        raise AuthError("bad auth_date") from e
    current = time.time() if now is None else now
    if auth_date <= 0 or current - auth_date > max_age:
        raise AuthError("initData expired")
    if auth_date - current > 60:
        raise AuthError("auth_date in the future")

    try:
        user = json.loads(data.get("user", ""))
        user_id = int(user["id"])
    except (ValueError, KeyError, TypeError) as e:
        raise AuthError("no user in initData") from e
    if user_id <= 0:
        raise AuthError("bad user id")

    return TelegramUser(id=user_id, username=user.get("username"), first_name=user.get("first_name"))
