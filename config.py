"""
Конфигурация WhaleUnion.
Все секреты читаются из файла .env (см. .env.example), в коде их нет.
"""
import os
from dataclasses import dataclass

from dotenv import load_dotenv

# Подгружаем переменные из .env в окружение
load_dotenv()


def _int_env(name: str, default: int = 0) -> int:
    """Безопасно читаем целое число из окружения."""
    value = os.getenv(name, "").strip()
    try:
        return int(value) if value else default
    except ValueError:
        raise ValueError(f"Переменная {name} должна быть числом, получено: {value!r}")


@dataclass(frozen=True)
class Config:
    # Токен бота от @BotFather
    bot_token: str
    # Telegram ID админа, которому уходят обращения в поддержку
    admin_id: int
    # Путь к файлу SQLite
    db_path: str
    # Ключи бирж (пока заглушки, понадобятся при подключении реальной биржи)
    binance_api_key: str
    binance_api_secret: str
    bybit_api_key: str
    bybit_api_secret: str
    # Стартовый демо-баланс для новых пользователей (USDT)
    demo_start_balance: float
    # Адрес Telegram Mini App (https). Пусто — кнопка терминала не показывается
    webapp_url: str


config = Config(
    bot_token=os.getenv("BOT_TOKEN", ""),
    admin_id=_int_env("ADMIN_ID"),
    db_path=os.getenv("DB_PATH", "whaleunion.db"),
    binance_api_key=os.getenv("BINANCE_API_KEY", ""),
    binance_api_secret=os.getenv("BINANCE_API_SECRET", ""),
    bybit_api_key=os.getenv("BYBIT_API_KEY", ""),
    bybit_api_secret=os.getenv("BYBIT_API_SECRET", ""),
    demo_start_balance=float(os.getenv("DEMO_START_BALANCE", "1000")),
    webapp_url=os.getenv("WEBAPP_URL", "").strip(),
)

# Короткий алиас — так требовалось в ТЗ
ADMIN_ID = config.admin_id
