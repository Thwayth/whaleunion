# WhaleUnion — архитектура платформы

WhaleUnion — самостоятельная криптоторговая платформа: свой аккаунт, свой ledger,
свой order management и matching, свои позиции, маржа, риск, комиссии, журнал и терминал.
Внешние биржи (Binance, Bybit, MEXC, BingX, Bitunix) — опциональные площадки исполнения,
а не основа системы.

Документ описывает целевую production-архитектуру и путь к ней от текущего кода.

---

## 0. Инварианты (не обсуждаются, проверяются кодом и тестами)

1. **Один Core для всех режимов.** PAPER, EXTERNAL и LIVE используют одни и те же OMS,
   Risk, Margin, PNL, Fees и Journal. Режимы различаются только реализацией провайдеров.
2. **Двойная запись.** Любое изменение баланса — это проводка в ledger (сумма дебетов
   равна сумме кредитов). Баланс не хранится — он выводится из журнала проводок.
3. **Изоляция книг.** У PAPER и LIVE разные книги ledger (`book = paper | live`).
   Ни один код-путь не переносит стоимость между книгами. Это ограничение на уровне БД.
4. **Цены не задаёт оператор.** Index и mark price считаются из внешних референсных
   источников (медиана нескольких площадок). Ликвидации и PNL в LIVE считаются только
   по mark price из независимого индекса. Ручная правка цены отсутствует как функция.
5. **LIVE закрыт по умолчанию.** Ядро стартует в LIVE только при наличии сертифицированных
   `CustodyProvider` и `ComplianceProvider` и включённого юр. флага. Иначе — отказ при старте.
6. **Активы клиентов отделены от средств компании** (segregation) и ежедневно сверяются
   с кастодианом (reconciliation). Расхождение → автоматическая остановка выводов и алерт.
7. **Идемпотентность и аудит.** Каждая команда (ордер, вывод, проводка) имеет idempotency key.
   Журнал событий append-only, без UPDATE/DELETE.
8. **Ключи никогда не у нас в открытом виде.** Приватные ключи кошельков — только у
   MPC/HSM-провайдера. API-ключи внешних бирж — зашифрованы (KMS), без права вывода.

---

## 1. Аудит текущего кода

| Компонент | Где сейчас | Статус | Что делать |
|---|---|---|---|
| Модель ордера, позиции, плечо, ликвидация, комиссии, PNL | `webapp/src/paper/services.js` | **Подходит по логике**, но живёт в браузере и считает балансы напрямую | Перенести на бэкенд в `core/` как доменную логику; балансы — через ledger |
| Режимы `paper \| real` и роутер сервисов | `paper/services.js` (`runPaperOperation`) | **Правильная идея** | Превратить в провайдеры (`ExecutionProvider` и др.) по интерфейсам ниже |
| Paper-портфель и история | `paper/PaperContext.jsx` + localStorage | Прототип | Состояние переезжает в Postgres (книга `paper`), фронт только отображает |
| Реестр пар, 1000x-контракты | `webapp/src/data/markets.js` | **Подходит** как основа Instruments | Вынести в `core/instruments` (БД + конфиг) |
| Демо-цены и свечи | `data/markets.js` (`unitPrice`, `demoCandles`) | Не подходит для production | Заменить на Market Data Service с реальными котировками; генератор оставить только для офлайн-тестов |
| Подключения бирж и кошелька | `webapp/src/state/connection.jsx` | Прототип | → `venues` (EXTERNAL) на бэкенде; ключи — в KMS |
| UI: терминал, график, стакан, формы, шторки | `webapp/src/components`, `screens`, `paper/ui.jsx` | **Подходит** | Остаётся; источник данных — API, а не локальные сервисы |
| Telegram-бот | `bot.py`, `handlers/` | Подходит как канал | Перевести на webhook; бот — клиент API, без своей бизнес-логики |
| SQLite с демо-балансом | `database/db.py`, `services/exchange.py` | **Не подходит** | Удалить после переноса; заменить Postgres + ledger |
| Проверка пользователя | нет (initData не проверяется) | Отсутствует | Обязательно: проверка подписи initData на сервере |

Итог: доменная логика и UI переиспользуются; меняется место исполнения (браузер → сервер),
модель денег (прямые балансы → ledger) и источник цен (генератор → рынок).

---

## 2. Слои

```text
┌──────────────────────────────── CLIENTS ─────────────────────────────────┐
│  Telegram Mini App (терминал)      Telegram Bot      (позже) Web / API   │
└───────────────────────────────────┬───────────────────────────────────────┘
                                    │ HTTPS + WebSocket, auth: initData → JWT
┌───────────────────────────────────▼───────────────────────────────────────┐
│ API GATEWAY        auth · rate limit · idempotency · версии API            │
├───────────────────────────────────────────────────────────────────────────┤
│ WHALEUNION CORE                                                            │
│  Accounts · Ledger · Instruments · OMS · Risk · Margin · Positions · PNL   │
│  Fees · Liquidation · Journal(Event Store)                                 │
├──────────────┬────────────────┬──────────────────┬────────────────────────┤
│ EXECUTION    │ MARKET DATA    │ CUSTODY / ASSETS │ COMPLIANCE             │
│ Matching     │ Index / Mark   │ Deposits         │ KYC · AML · Sanctions  │
│ engine       │ Свечи, стакан  │ Withdrawals      │ Travel Rule · Limits   │
│ Liquidity    │ Тикеры         │ Reconciliation   │ Отчётность             │
├──────────────┴────────────────┴──────────────────┴────────────────────────┤
│ PROVIDERS (сменные реализации)                                             │
│  PaperExecution · InternalMatching · ExternalVenue(Binance…) · Broker      │
│  RefPriceFeed · MPC/HSM Custody · KYC vendor · Market makers               │
└───────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Core

| Модуль | Ответственность |
|---|---|
| **Accounts** | Пользователь (Telegram ID → `user_id`), торговые счета: `spot`, `futures`, в книге `paper` или `live`. Статус KYC берётся из Compliance. |
| **Ledger** | Двойная запись. Счета ledger: `user:{id}:{book}:{asset}:available`, `…:locked`, `…:margin`, `fees:{book}`, `custody:{book}:{asset}`, `insurance:{book}`. Баланс = сумма проводок. |
| **Instruments** | Реестр: `BTC-USDT` (spot), `BTC-USDT-PERP`, тик, лот, мин. ордер, макс. плечо, шкала маржи, статус торгов. |
| **OMS** | Приём ордеров, валидация, резервирование средств (`available → locked`), жизненный цикл: `new → accepted → partially_filled → filled \| cancelled \| rejected`. |
| **Risk (pre-trade)** | Лимиты плеча по инструменту и уровню KYC, макс. размер позиции, дневной убыток, kill switch (глобальный, по инструменту, по пользователю). |
| **Margin & Positions** | Изолированная и (позже) кросс-маржа, средняя цена входа, mark-to-market по mark price, уровень маржи. |
| **Liquidation** | Мониторинг по mark price, частичная или полная ликвидация, страховой фонд, ADL как последний шаг. Все шаги проходят через ledger. |
| **Fees** | Тарифная сетка maker/taker, VIP-уровни, funding для бессрочных. Комиссия — отдельная проводка. |
| **PNL** | Реализованный (из fills) и нереализованный (по mark). Funding отдельной строкой. |
| **Journal / Event Store** | Append-only события: `OrderAccepted`, `Fill`, `PositionChanged`, `LedgerPosted`, `Liquidated`, `DepositCredited`, `WithdrawalRequested`… Источник истории, аудита и пересборки состояния. |

### 2.2 Execution / Liquidity

- **Matching Engine** — собственный order book (price-time priority), отдельный однопоточный
  сервис на инструмент. В LIVE он работает только при наличии ликвидности (см. ниже).
- **LiquidityProvider** — источник встречной ликвидности для LIVE: маркет-мейкеры по договору,
  хеджирование чистой позиции у внешнего контрагента, брокерский партнёр.
- **ExecutionProvider** — куда уходит исполнение ордера:
  - `PaperExecution` — симуляция: исполнение по реальной котировке + модель проскальзывания;
  - `InternalMatching` — собственный стакан WhaleUnion;
  - `ExternalVenue` — ордер на биржу пользователя через адаптер;
  - `BrokerExecution` — исполнение у лицензированного партнёра.

### 2.3 Market Data

- Сбор публичных котировок с нескольких площадок → **index price** (медиана, отсечение выбросов,
  проверка устаревания).
- **Mark price** = index ± сглаженный basis; для ликвидаций и нереализованного PNL.
- Свечи, тикеры, стакан. В PAPER и LIVE используются одни и те же реальные котировки.
- Генератор демо-цен остаётся только для офлайн-разработки и тестов.

### 2.4 Custody / Assets

| Компонент | Реализация | Требует партнёра |
|---|---|---|
| Хранение ключей (hot/warm/cold) | MPC или HSM | **Да** — институциональный custody/MPC-провайдер или собственная инфраструктура только после security-аудита |
| Депозитные адреса | выдаёт CustodyProvider на пользователя | Да (через провайдера) |
| Зачисление депозита | вебхук провайдера → N подтверждений → AML-скоринг → проводка в ledger | Да |
| Выводы | запрос → risk/AML → (ручной апрув сверх порога) → подпись у провайдера → проводка | Да |
| Reconciliation | ежедневная сверка: сумма ledger `custody:live:*` = балансы у кастодиана | — |
| Segregation | раздельные vault/субсчета клиентов и компании у кастодиана | Да |
| Proof of reserves | периодическая публикация (Merkle tree обязательств + подтверждение активов) | желательно аудитор |

Собственная генерация и хранение приватных ключей в этом проекте **не реализуются**.

### 2.5 Compliance

Требует специализированных провайдеров и юристов: KYC/KYB, AML-скоринг транзакций,
санкционный скрининг, Travel Rule, лимиты по юрисдикциям (в т.ч. ограничения на плечо
для розничных клиентов), регуляторная отчётность. Лицензия для оказания услуг с
криптоактивами (VASP/CASP или аналог) — до включения LIVE. Это не задача кода, но в коде
есть точка подключения и флаги-гейты.

### 2.6 API

- REST для команд и запросов, WebSocket для котировок, ордеров и позиций в реальном времени.
- Аутентификация: подпись Telegram initData проверяется на сервере → короткоживущий JWT.
- Каждая мутация требует `Idempotency-Key`. Ответ всегда содержит `book: paper | live`.

### 2.7 Frontend

- Терминал (текущий Mini App) становится чистым клиентом API.
- Режим (`PAPER`, `LIVE`, `EXTERNAL: Binance`…) виден на каждом экране; PAPER — фиолетовая
  маркировка, как сейчас.
- Внешние биржи и кошельки — раздел «External Accounts» в «Активах».

---

## 3. Интерфейсы между слоями

Ниже — контракты. Core зависит только от них; конкретные реализации подключаются в конфигурации.

```ts
type Book = "paper" | "live";
type Decimal = string; // деньги только как строки/decimal, никогда float

// ---------- Ledger ----------
interface Ledger {
  post(tx: { idempotencyKey: string; book: Book; reason: string; entries: Entry[] }): Promise<TxId>;
  balance(account: LedgerAccount): Promise<Decimal>;
}
interface Entry { account: LedgerAccount; debit?: Decimal; credit?: Decimal; asset: string }
// Инвариант: sum(debit) == sum(credit) по каждому asset; все entries в одной book.

// ---------- Market Data ----------
interface PriceSource {            // одна внешняя площадка (публичные данные)
  id: string;
  ticker(symbol: string): Promise<{ bid: Decimal; ask: Decimal; last: Decimal; ts: number }>;
  candles(symbol: string, tf: string, limit: number): Promise<Candle[]>;
  book(symbol: string, depth: number): Promise<OrderBookSnapshot>;
}
interface MarketData {             // Core видит только это
  indexPrice(instrument: string): Promise<{ price: Decimal; sources: string[]; ts: number }>;
  markPrice(instrument: string): Promise<{ price: Decimal; ts: number }>;
  subscribe(instrument: string, onTick: (t: Tick) => void): Unsubscribe;
}

// ---------- Execution ----------
interface ExecutionProvider {
  id: "paper" | "internal" | `external:${string}` | `broker:${string}`;
  book: Book;
  submit(order: AcceptedOrder): Promise<void>;            // результат приходит событиями
  cancel(orderId: string): Promise<void>;
  onEvent(cb: (e: Fill | OrderRejected | OrderCancelled) => void): Unsubscribe;
}

interface LiquidityProvider {      // только для InternalMatching в LIVE
  quote(instrument: string, side: Side, qty: Decimal): Promise<Quote>;
  hedge(netExposure: { instrument: string; qty: Decimal }): Promise<HedgeResult>;
}

// ---------- Custody (только LIVE, только через провайдера) ----------
interface CustodyProvider {
  certified: boolean;              // false → LIVE не стартует
  depositAddress(userId: string, asset: string, network: string): Promise<string>;
  onDeposit(cb: (d: { txHash: string; asset: string; amount: Decimal; confirmations: number; address: string }) => void): Unsubscribe;
  requestWithdrawal(w: { idempotencyKey: string; userId: string; asset: string; network: string; amount: Decimal; to: string }): Promise<{ providerId: string }>;
  balances(): Promise<Record<string, Decimal>>;   // для reconciliation
}

// ---------- Compliance ----------
interface ComplianceProvider {
  certified: boolean;
  kycStatus(userId: string): Promise<"none" | "pending" | "verified" | "rejected">;
  screenAddress(address: string, network: string): Promise<{ risk: "low" | "medium" | "high"; reasons: string[] }>;
  screenTransfer(t: TransferInfo): Promise<{ allow: boolean; reasons: string[] }>;
  limits(userId: string): Promise<{ maxLeverage: number; dailyWithdrawal: Decimal; products: string[] }>;
}

// ---------- External venue (опционально, ветка EXTERNAL) ----------
interface ExternalVenueAdapter extends ExecutionProvider {
  validateKey(): Promise<{ canTrade: boolean; canWithdraw: boolean }>;  // canWithdraw=true → отказ
  balances(): Promise<Record<string, Decimal>>;
  positions(): Promise<ExternalPosition[]>;
}
```

### Как режимы собираются из одних и тех же частей

| | PAPER | EXTERNAL | LIVE (будущее) |
|---|---|---|---|
| Book | `paper` | — (деньги на бирже, у нас только журнал) | `live` |
| Ledger | да, книга `paper` | нет, балансы читаются с биржи | да, книга `live` |
| ExecutionProvider | `PaperExecution`, позже `InternalMatching` | `ExternalVenueAdapter` | `InternalMatching` + `LiquidityProvider` или `BrokerExecution` |
| MarketData | реальные котировки | котировки площадки | реальные котировки |
| Custody | не нужен; «пополнение» = проводка с тренировочного счёта эмиссии `paper` | не нужен | `CustodyProvider` (certified) |
| Compliance | не нужен | базовый | `ComplianceProvider` (certified) |
| OMS / Risk / Margin / PNL / Fees / Journal | **общие** | **общие** (pre-trade risk — тоже наш) | **общие** |

Один и тот же код ордера, риска и PNL работает во всех трёх колонках — отличаются только
подставленные провайдеры. Так PAPER становится честным тестом будущего LIVE.

---

## 4. Технологии

| Слой | Выбор на старте | Когда масштабировать |
|---|---|---|
| API, OMS, Risk, Ledger | Python 3.12, FastAPI, SQLAlchemy | — |
| Matching Engine | Python-сервис за интерфейсом | Rust/Go при реальной нагрузке; интерфейс не меняется |
| БД | PostgreSQL (ledger — SERIALIZABLE, CHECK-ограничения на книги) | партиционирование журнала |
| События | Postgres outbox → Redis Streams | Kafka/NATS |
| Секреты | KMS (облачный) для API-ключей бирж | HSM |
| Бот | aiogram 3 на webhook, клиент API | — |
| Фронтенд | текущий React + Tailwind Mini App | Web-терминал на тех же компонентах |

---

## 5. Поэтапный план

| Фаза | Что делаем | Деньги |
|---|---|---|
| **1. Core на сервере** | FastAPI + Postgres; проверка initData; Accounts; Ledger (книга `paper`); перенос paper-логики из браузера в Core (OMS, Margin, PNL, Fees, Liquidation); Journal; бот на webhook | только paper |
| **2. Market Data** | PriceSource для 2–3 площадок, index/mark price, свечи и стакан из реальных данных во фронтенде | только paper |
| **3. Internal Matching (paper)** | Собственный стакан WhaleUnion: пользователи paper-счетов торгуют друг с другом. Обкатка matching engine без денег | только paper |
| **4. External venues** | `ExternalVenueAdapter` для Binance/Bybit testnet, затем остальных; проверка `canWithdraw=false`; общий журнал | деньги на биржах пользователей |
| **5. Compliance + Custody (гейт)** | Юр. структура и лицензия, выбор custody/MPC и KYC-провайдеров, интеграция по интерфейсам, reconciliation, security-аудит, пентест | — |
| **6. LIVE** | Включение книги `live` за флагом после аудита: депозиты/выводы через кастодиана, InternalMatching + LiquidityProvider или брокерское исполнение | реальные, только после фазы 5 |

Фазы 1–4 полностью в зоне разработки. Фаза 5 — в первую очередь юридическая и
организационная; без её завершения код LIVE не включается (инвариант 5).

---

## 6. Чего нет и не будет в коде до фазы 5

- Генерации и хранения приватных ключей кошельков.
- Депозитных адресов, зачислений и выводов реальных средств.
- Конвертации paper-средств во что-либо, кроме paper.
- Ручного управления ценами, PNL или ликвидациями.
