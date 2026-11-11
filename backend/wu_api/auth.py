"""
Проверка пользователя Telegram — только на сервере. Два входа в один и тот же счёт:

1. Mini App: заголовок  Authorization: tma <initData>
   data_check_string = все пары key=value, кроме `hash`, отсортированные по ключу, через \\n
   secret_key        = HMAC_SHA256(key="WebAppData", msg=bot_token)           (сырые байты)
   hash              = hex(HMAC_SHA256(key=secret_key, msg=data_check_string))

2. Сайт: кнопка «Войти через Telegram» (Login Widget) → POST /api/auth/telegram →
   сессионный токен, дальше заголовок  Authorization: web <token>
   secret_key        = SHA256(bot_token)                                      (сырые байты)
   hash              = hex(HMAC_SHA256(key=secret_key, msg=data_check_string))

Плюс проверка свежести по auth_date. Telegram ID берётся ТОЛЬКО из проверенных данных.
"""
import base64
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


# ---------------------------------------------------------------- вход на сайте

def _check_auth_date(raw: str, max_age: int, now: float | None, label: str) -> None:
    try:
        auth_date = int(raw)
    except (TypeError, ValueError) as e:
        raise AuthError("bad auth_date") from e
    current = time.time() if now is None else now
    if auth_date <= 0 or current - auth_date > max_age:
        raise AuthError(f"{label} expired")
    if auth_date - current > 60:
        raise AuthError("auth_date in the future")


def _login_fields(data: dict) -> dict[str, str]:
    """Поля Login Widget → строки. Подписаны все поля, которые прислал Telegram, поэтому берём все."""
    if not isinstance(data, dict) or not data or len(data) > 16:
        raise AuthError("missing login data")
    fields: dict[str, str] = {}
    for k, v in data.items():
        if not isinstance(k, str) or isinstance(v, bool) or not isinstance(v, (str, int)):
            raise AuthError("malformed login data")
        s = str(v)
        if len(k) > 64 or len(s) > 1024:
            raise AuthError("malformed login data")
        fields[k] = s
    return fields


def sign_login_widget(fields: dict[str, str], bot_token: str) -> dict[str, str]:
    """Подписать данные Login Widget (нужно для тестов и локальной отладки с тестовым токеном)."""
    dcs = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    secret = hashlib.sha256(bot_token.encode()).digest()
    return {**fields, "hash": hmac.new(secret, dcs.encode(), hashlib.sha256).hexdigest()}


def verify_login_widget(data: dict, bot_token: str, max_age: int = 86400, now: float | None = None) -> TelegramUser:
    """Проверить данные кнопки «Войти через Telegram» (Telegram Login Widget)."""
    if not bot_token:
        raise AuthError("server misconfigured: no bot token")
    fields = _login_fields(data)
    received = fields.pop("hash", None)
    if not received:
        raise AuthError("hash missing")

    dcs = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    secret = hashlib.sha256(bot_token.encode()).digest()
    expected = hmac.new(secret, dcs.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected.encode(), received.encode()):
        raise AuthError("bad signature")

    _check_auth_date(fields.get("auth_date", "0"), max_age, now, "login data")

    try:
        user_id = int(fields["id"])
    except (KeyError, ValueError) as e:
        raise AuthError("no user in login data") from e
    if user_id <= 0:
        raise AuthError("bad user id")

    return TelegramUser(id=user_id, username=fields.get("username"), first_name=fields.get("first_name"))


def _session_key(bot_token: str, extra_secret: str) -> bytes:
    """Ключ подписи сессий сайта. Смена BOT_TOKEN или WEB_SESSION_SECRET разлогинивает всех."""
    if not bot_token:
        raise AuthError("server misconfigured: no bot token")
    return hmac.new(bot_token.encode(), f"wu-web-session-v1:{extra_secret}".encode(), hashlib.sha256).digest()


def issue_session(
    user: TelegramUser, bot_token: str, extra_secret: str = "", ttl: int = 604800, now: float | None = None
) -> tuple[str, int]:
    """Сессионный токен сайта: base64url(JSON).hex(HMAC). Возвращает (token, exp в секундах)."""
    exp = int(time.time() if now is None else now) + int(ttl)
    payload = json.dumps(
        {"id": user.id, "u": user.username, "n": user.first_name, "exp": exp},
        separators=(",", ":"),
        ensure_ascii=False,
    )
    body = base64.urlsafe_b64encode(payload.encode()).rstrip(b"=").decode()
    sig = hmac.new(_session_key(bot_token, extra_secret), body.encode(), hashlib.sha256).hexdigest()
    return f"{body}.{sig}", exp


def verify_session(token: str, bot_token: str, extra_secret: str = "", now: float | None = None) -> TelegramUser:
    key = _session_key(bot_token, extra_secret)
    if not token or len(token) > 2048:
        raise AuthError("missing session")
    body, sep, received = token.partition(".")
    if not sep or not body or not received:
        raise AuthError("malformed session")

    expected = hmac.new(key, body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected.encode(), received.encode()):
        raise AuthError("bad signature")

    try:
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        user_id = int(payload["id"])
        exp = int(payload["exp"])
    except (ValueError, KeyError, TypeError) as e:
        raise AuthError("malformed session") from e
    if user_id <= 0:
        raise AuthError("bad user id")
    if (time.time() if now is None else now) >= exp:
        raise AuthError("session expired")

    return TelegramUser(id=user_id, username=payload.get("u"), first_name=payload.get("n"))


def authenticate(
    authorization: str | None,
    bot_token: str,
    init_data_max_age: int = 86400,
    session_secret: str = "",
    now: float | None = None,
) -> TelegramUser:
    """Пользователь по заголовку Authorization: `tma <initData>` (Mini App) или `web <token>` (сайт)."""
    if not authorization:
        raise AuthError("no credentials")
    if authorization.startswith("tma "):
        return verify_init_data(authorization[4:], bot_token, init_data_max_age, now)
    if authorization.startswith("web "):
        return verify_session(authorization[4:], bot_token, session_secret, now)
    raise AuthError("unsupported authorization scheme")


def user_from_authorization(authorization: str | None) -> TelegramUser:
    """То же, что authenticate, с настройками сервера."""
    from .config import settings

    return authenticate(authorization, settings.bot_token, settings.init_data_max_age, settings.web_session_secret)
