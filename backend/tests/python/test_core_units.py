"""Юнит-тесты без БД: initData, цены, триггеры, хэш запроса.
Запуск: cd backend && python -m unittest discover -s tests/python -v
"""
import json
import sys
import time
import types
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

# asyncpg нужен только core/db; для юнит-тестов подменяем модулем-заглушкой
if "asyncpg" not in sys.modules:
    try:
        import asyncpg  # noqa: F401
    except ImportError:
        stub = types.ModuleType("asyncpg")
        stub.Pool = stub.Connection = stub.Record = object
        stub.PostgresError = Exception
        sys.modules["asyncpg"] = stub

from wu_api.auth import (  # noqa: E402
    AuthError,
    TelegramUser,
    authenticate,
    issue_session,
    sign_init_data,
    sign_login_widget,
    verify_init_data,
    verify_login_widget,
    verify_session,
)
from wu_api.core import request_hash  # noqa: E402
from wu_api.prices import instrument_price, unit_price  # noqa: E402
from wu_api.triggers import check_conditional_fill, check_limit_fill, check_trigger  # noqa: E402
from wu_api.mexc import _candles_from_futures_kline, _candles_from_spot_kline  # noqa: E402

TOKEN = "123456:TEST-token-for-unit-tests"
NOW = 1_791_462_000


def init_data(**over):
    fields = {
        "auth_date": str(NOW - 60),
        "query_id": "AAH",
        "user": json.dumps({"id": 42, "first_name": "Whale", "username": "whale"}, separators=(",", ":")),
        "signature": "sig-from-telegram",  # участвует в HMAC вместе с остальными полями
    }
    fields.update(over)
    return sign_init_data(fields, TOKEN)


class InitDataTest(unittest.TestCase):
    def test_valid(self):
        u = verify_init_data(init_data(), TOKEN, now=NOW)
        self.assertEqual((u.id, u.username), (42, "whale"))

    def test_tampered_user_id(self):
        data = init_data().replace("%22id%22%3A42", "%22id%22%3A43")
        with self.assertRaises(AuthError):
            verify_init_data(data, TOKEN, now=NOW)

    def test_wrong_token(self):
        with self.assertRaises(AuthError):
            verify_init_data(init_data(), "999:other", now=NOW)

    def test_expired_and_future(self):
        with self.assertRaises(AuthError):
            verify_init_data(init_data(auth_date=str(NOW - 90000)), TOKEN, max_age=86400, now=NOW)
        with self.assertRaises(AuthError):
            verify_init_data(init_data(auth_date=str(NOW + 3600)), TOKEN, now=NOW)

    def test_missing_parts(self):
        for data in ["", "auth_date=1", init_data().split("&hash=")[0]]:
            with self.assertRaises(AuthError):
                verify_init_data(data, TOKEN, now=NOW)
        no_user = sign_init_data({"auth_date": str(NOW)}, TOKEN)
        with self.assertRaises(AuthError):
            verify_init_data(no_user, TOKEN, now=NOW)

    def test_duplicate_key_rejected(self):
        with self.assertRaises(AuthError):
            verify_init_data(init_data() + "&auth_date=1", TOKEN, now=NOW)

    def test_no_server_token(self):
        with self.assertRaises(AuthError):
            verify_init_data(init_data(), "", now=NOW)


def login_data(**over):
    """Данные кнопки «Войти через Telegram» в том виде, как их отдаёт виджет (id и auth_date — числа)."""
    fields = {"id": "42", "first_name": "Кит", "username": "whale", "photo_url": "https://t.me/i/x.jpg", "auth_date": str(NOW - 60)}
    fields.update(over)
    signed = sign_login_widget(fields, TOKEN)
    return {**signed, "id": int(signed["id"]), "auth_date": int(signed["auth_date"])}


class WebLoginTest(unittest.TestCase):
    def test_valid(self):
        u = verify_login_widget(login_data(), TOKEN, now=NOW)
        self.assertEqual((u.id, u.username, u.first_name), (42, "whale", "Кит"))

    def test_tampered_or_wrong_token(self):
        with self.assertRaises(AuthError):
            verify_login_widget({**login_data(), "id": 43}, TOKEN, now=NOW)
        with self.assertRaises(AuthError):
            verify_login_widget(login_data(), "999:other", now=NOW)
        with self.assertRaises(AuthError):
            verify_login_widget({**login_data(), "hash": "ы" * 64}, TOKEN, now=NOW)

    def test_expired_missing_malformed(self):
        with self.assertRaises(AuthError):
            verify_login_widget(login_data(auth_date=str(NOW - 90000)), TOKEN, now=NOW)
        no_hash = login_data()
        del no_hash["hash"]
        for data in [{}, no_hash, {"id": 42, "hash": ["x"]}, {**login_data(), "id": True}, "id=42"]:
            with self.assertRaises(AuthError):
                verify_login_widget(data, TOKEN, now=NOW)
        with self.assertRaises(AuthError):
            verify_login_widget(login_data(), "", now=NOW)

    def test_init_data_is_not_login_data(self):
        # Подпись Mini App и подпись сайта считаются на разных ключах — одна не подходит вместо другой
        fields = {"id": "42", "auth_date": str(NOW - 60)}
        mini_app_hash = sign_init_data(fields, TOKEN).split("hash=")[1]
        with self.assertRaises(AuthError):
            verify_login_widget({**fields, "hash": mini_app_hash}, TOKEN, now=NOW)


class WebSessionTest(unittest.TestCase):
    USER = TelegramUser(id=42, username="whale", first_name="Кит")

    def test_roundtrip(self):
        token, exp = issue_session(self.USER, TOKEN, ttl=3600, now=NOW)
        self.assertEqual(exp, NOW + 3600)
        self.assertEqual(verify_session(token, TOKEN, now=NOW + 3599), self.USER)

    def test_expired(self):
        token, _ = issue_session(self.USER, TOKEN, ttl=3600, now=NOW)
        with self.assertRaises(AuthError):
            verify_session(token, TOKEN, now=NOW + 3600)

    def test_forged(self):
        token, _ = issue_session(self.USER, TOKEN, ttl=3600, now=NOW)
        body, sig = token.split(".")
        other, _ = issue_session(TelegramUser(id=43, username=None, first_name=None), "999:other", ttl=3600, now=NOW)
        for bad in ["", "abc", body, f"{body}.", f"{other.split('.')[0]}.{sig}", other, f"{body}.{'ы' * 64}"]:
            with self.assertRaises(AuthError):
                verify_session(bad, TOKEN, now=NOW)

    def test_secret_rotation_logs_everyone_out(self):
        token, _ = issue_session(self.USER, TOKEN, "old", ttl=3600, now=NOW)
        self.assertEqual(verify_session(token, TOKEN, "old", now=NOW).id, 42)
        with self.assertRaises(AuthError):
            verify_session(token, TOKEN, "new", now=NOW)

    def test_no_server_token(self):
        with self.assertRaises(AuthError):
            issue_session(self.USER, "", now=NOW)
        with self.assertRaises(AuthError):
            verify_session("a.b", "", now=NOW)


class AuthorizationHeaderTest(unittest.TestCase):
    def test_both_schemes_give_same_user(self):
        token, _ = issue_session(TelegramUser(id=42, username="whale", first_name="Whale"), TOKEN, now=NOW)
        mini_app = authenticate("tma " + init_data(), TOKEN, now=NOW)
        site = authenticate("web " + token, TOKEN, now=NOW)
        self.assertEqual(mini_app, site)

    def test_rejected(self):
        token, _ = issue_session(TelegramUser(id=42, username=None, first_name=None), TOKEN, now=NOW)
        for header in [None, "", token, "Bearer " + token, "tma " + token, "web " + init_data()]:
            with self.assertRaises(AuthError):
                authenticate(header, TOKEN, now=NOW)


class PricesTest(unittest.TestCase):
    def test_stables_and_unknown(self):
        self.assertEqual(unit_price("USDT"), Decimal("1"))
        self.assertIsNone(unit_price("XYZ"))

    def test_deterministic_and_small_move(self):
        t = 1_791_462_000_000
        self.assertEqual(unit_price("BTC", t), unit_price("BTC", t))
        a, b = unit_price("BTC", t), unit_price("BTC", t + 30_000)
        self.assertLess(abs(b / a - 1), Decimal("0.02"))

    def test_thousand_contract(self):
        t = 1_791_462_000_000
        self.assertEqual(instrument_price("PEPE", Decimal(1000), t), unit_price("PEPE", t) * 1000)


class LimitFillTest(unittest.TestCase):
    def test_long_short_limits(self):
        self.assertTrue(check_limit_fill("long", 99, 100))
        self.assertFalse(check_limit_fill("long", 101, 100))
        self.assertTrue(check_limit_fill("short", 101, 100))
        self.assertFalse(check_limit_fill("short", 99, 100))

    def test_conditional_stop_entry(self):
        self.assertTrue(check_conditional_fill("long", 101, 100))
        self.assertFalse(check_conditional_fill("long", 99, 100))
        self.assertTrue(check_conditional_fill("short", 99, 100))
        self.assertFalse(check_conditional_fill("short", 101, 100))


class TriggerTest(unittest.TestCase):
    def test_long(self):
        self.assertEqual(check_trigger("long", 90, 91, None, None), ("liq", 91))
        self.assertEqual(check_trigger("long", 95, 80, None, 96), ("sl", 96))
        self.assertEqual(check_trigger("long", 110, 80, 105, None), ("tp", 105))
        self.assertIsNone(check_trigger("long", 100, 80, 110, 90))

    def test_short(self):
        self.assertEqual(check_trigger("short", 120, 115, None, None), ("liq", 115))
        self.assertEqual(check_trigger("short", 104, 130, None, 103), ("sl", 103))
        self.assertEqual(check_trigger("short", 90, 130, 95, None), ("tp", 95))


class KlineParseTest(unittest.TestCase):
    def test_futures_kline_mult(self):
        data = {
            "time": [1609740600, 1609740660],
            "open": [100.0, 101.0],
            "high": [102.0, 103.0],
            "low": [99.0, 100.5],
            "close": [101.0, 102.5],
            "vol": [10.0, 11.0],
        }
        c = _candles_from_futures_kline(data, mult=2.0)
        self.assertEqual(len(c), 2)
        self.assertEqual(c[0]["c"], 202.0)
        self.assertEqual(c[0]["t"], 1609740600000)

    def test_spot_kline(self):
        rows = [[1609740600000, "1", "2", "0.5", "1.5", "100"]]
        c = _candles_from_spot_kline(rows, mult=1.0)
        self.assertEqual(len(c), 1)
        self.assertEqual(c[0]["o"], 1.0)
        self.assertEqual(c[0]["v"], 100.0)


class RequestHashTest(unittest.TestCase):
    def test_normalized(self):
        self.assertEqual(request_hash("add", {"amount": Decimal("1000")}), request_hash("add", {"amount": Decimal("1000.00")}))
        self.assertNotEqual(request_hash("add", {"amount": Decimal("1000")}), request_hash("add", {"amount": Decimal("1001")}))
        self.assertNotEqual(request_hash("add", {"amount": Decimal("1")}), request_hash("remove", {"amount": Decimal("1")}))


if __name__ == "__main__":
    unittest.main()
