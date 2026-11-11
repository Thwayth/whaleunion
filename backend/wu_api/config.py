"""Настройки API из переменных окружения."""
import os
from dataclasses import dataclass, field


def _list(name: str, default: str) -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


@dataclass(frozen=True)
class Settings:
    # Postgres (Render: Internal Database URL)
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", ""))
    # Токен бота — секрет для проверки подписи Telegram initData
    bot_token: str = field(default_factory=lambda: os.getenv("BOT_TOKEN", ""))
    # Срок жизни initData, секунд
    init_data_max_age: int = field(default_factory=lambda: int(os.getenv("INITDATA_MAX_AGE", "86400")))
    # Сайт: срок жизни сессии после входа через Telegram, секунд (по умолчанию 7 дней)
    web_session_ttl: int = field(default_factory=lambda: int(os.getenv("WEB_SESSION_TTL", "604800")))
    # Сайт: добавка к ключу подписи сессий. Поменять значение — разлогинить всех на сайте
    web_session_secret: str = field(default_factory=lambda: os.getenv("WEB_SESSION_SECRET", ""))
    # Откуда разрешены запросы браузера (Mini App и сайт)
    cors_origins: list[str] = field(
        default_factory=lambda: _list("CORS_ORIGINS", "https://whaleunion-app.onrender.com")
    )
    # Интервал проверки TP/SL/ликвидаций и опроса живых цен MEXC, секунд
    trigger_interval: float = field(default_factory=lambda: float(os.getenv("TRIGGER_INTERVAL", "2")))


settings = Settings()
