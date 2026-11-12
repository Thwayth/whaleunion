import { useState } from "react";
import { IconAlert, IconCheck, IconChevron, IconExternal, IconEye, IconEyeOff, IconKey, IconLock, IconShield } from "../components/Icons";
import { Button, Field, Notice, ScreenHeader } from "../components/ui";
import { haptic, hapticSuccess, openExternal } from "../lib/telegram";
import { EXCHANGES, useConnections } from "../state/connection";

// Инструкции: как выпустить ключ БЕЗ права вывода.
// Названия пунктов на сайтах бирж меняются — формулировки общие, без привязки к точным кнопкам.
const GUIDES = {
  binance: {
    link: "https://www.binance.com/ru/my/settings/api-management",
    linkLabel: "Открыть управление API",
    testnetLink: "https://testnet.binancefuture.com",
    keyLabel: "API Key",
    secretLabel: "Secret Key",
    steps: [
      "Войдите на binance.com → Профиль → «Управление API».",
      "Нажмите «Создать API» → «Сгенерированный системой», задайте название, например WhaleUnion.",
      "Подтвердите создание (2FA / почта).",
      "Нажмите «Изменить ограничения» и включите: «Разрешить чтение», «Разрешить спот и маржинальную торговлю», «Разрешить фьючерсы».",
      "«Разрешить вывод» — оставьте ВЫКЛЮЧЕННЫМ.",
      "Скопируйте API Key и Secret Key. Secret показывается только один раз.",
    ],
  },
  bybit: {
    link: "https://www.bybit.com/app/user/api-management",
    linkLabel: "Открыть управление API",
    testnetLink: "https://testnet.bybit.com/app/user/api-management",
    keyLabel: "API Key",
    secretLabel: "API Secret",
    steps: [
      "Войдите на bybit.com → Профиль → «API» → «Создать новый ключ».",
      "Выберите «Ключи, сгенерированные системой» и тип «Транзакции API», задайте название.",
      "Права доступа: «Чтение и запись».",
      "Отметьте: Контракты / Единый торговый аккаунт — «Ордера» и «Позиции»; Спот — «Торговля».",
      "Раздел «Кошелёк»: «Перевод» и «Вывод средств» — НЕ отмечайте.",
      "Подтвердите 2FA и скопируйте API Key и API Secret.",
    ],
  },
  mexc: {
    link: "https://www.mexc.com",
    linkLabel: "Открыть сайт MEXC",
    testnetLink: null,
    keyLabel: "Access Key",
    secretLabel: "Secret Key",
    steps: [
      "Войдите на mexc.com → Профиль → «Управление API» → создайте новый ключ.",
      "Отметьте права: просмотр информации об аккаунте, торговля на споте, торговля фьючерсами.",
      "Вывод средств — НЕ отмечайте.",
      "Укажите заметку (например, WhaleUnion), при желании привяжите IP, подтвердите 2FA.",
      "Скопируйте Access Key и Secret Key — секрет показывается один раз.",
    ],
    note: "У MEXC торговля фьючерсами через API может быть доступна не всем аккаунтам — проверим это при проверке ключа.",
  },
  bingx: {
    link: "https://bingx.com",
    linkLabel: "Открыть сайт BingX",
    testnetLink: null,
    keyLabel: "API Key",
    secretLabel: "Secret Key",
    steps: [
      "Войдите на bingx.com → Профиль → «Управление API» → «Создать API».",
      "Задайте название (например, WhaleUnion) и пройдите подтверждение безопасности.",
      "Права: чтение, спот-торговля, торговля бессрочными фьючерсами.",
      "Вывод средств — НЕ включайте.",
      "Скопируйте API Key и Secret Key.",
    ],
  },
  bitunix: {
    link: "https://www.bitunix.com",
    linkLabel: "Открыть сайт Bitunix",
    testnetLink: null,
    keyLabel: "API Key",
    secretLabel: "Secret Key",
    steps: [
      "Войдите на bitunix.com → Профиль → раздел API → создайте новый ключ.",
      "Задайте название (например, WhaleUnion) и подтвердите 2FA.",
      "Права: чтение и торговля (фьючерсы / спот).",
      "Вывод средств — НЕ включайте.",
      "Скопируйте API Key и Secret Key — секрет показывается один раз.",
    ],
  },
};

const PERMISSIONS = [
  { label: "Чтение баланса и позиций", on: true },
  { label: "Торговля фьючерсами", on: true },
  { label: "Торговля спотом", on: true },
  { label: "Вывод средств", on: false },
];

/** Простая проверка формата: латиница и цифры, разумная длина. Права проверит сервер. */
function validateKey(value, label) {
  const v = value.trim();
  if (!v) return `Вставьте ${label}`;
  if (!/^[A-Za-z0-9_-]+$/.test(v)) return "Только латинские буквы, цифры, - и _, без пробелов";
  if (v.length < 16) return "Слишком короткий — проверьте, что скопировали целиком";
  if (v.length > 128) return "Слишком длинный";
  return null;
}

function Guide({ guide, testnet }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="wu-card overflow-hidden animate-fade-up" style={{ animationDelay: "60ms" }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent-soft">
          <IconKey size={18} />
        </span>
        <span className="flex-1 text-sm font-semibold text-slate-900">Как выпустить ключ без права вывода</span>
        <IconChevron size={18} className={`text-slate-500 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
      </button>

      {open && (
        <div className="border-t border-line/70 px-4 pb-4 pt-3">
          <ol className="space-y-2.5">
            {guide.steps.map((s, i) => {
              const critical = /ВЫКЛЮЧЕННЫМ|НЕ отмечайте|НЕ включайте/.test(s);
              return (
                <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed">
                  <span
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${
                      critical ? "bg-down/15 text-down" : "bg-accent/15 text-accent-soft"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className={critical ? "font-medium text-red-700" : "text-slate-600"}>{s}</span>
                </li>
              );
            })}
          </ol>

          {/* Итоговые права ключа */}
          <div className="mt-4 grid grid-cols-2 gap-1.5">
            {PERMISSIONS.map((p) => (
              <div
                key={p.label}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-medium ${
                  p.on ? "bg-up/10 text-emerald-700" : "bg-down/10 text-red-700"
                }`}
              >
                {p.on ? <IconCheck size={13} className="text-up" /> : <IconLock size={13} className="text-down" />}
                {p.label}: {p.on ? "вкл" : "выкл"}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openExternal(testnet && guide.testnetLink ? guide.testnetLink : guide.link)}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-accent-soft hover:text-slate-800"
          >
            {guide.linkLabel}
            {testnet && guide.testnetLink ? " (testnet)" : ""} <IconExternal size={13} />
          </button>
          {guide.note && <p className="mt-2 text-[11px] leading-relaxed text-amber-200/80">{guide.note}</p>}
          <p className="mt-2 text-[11px] text-slate-500">
            Названия пунктов могут немного отличаться в зависимости от версии сайта и языка.
          </p>
        </div>
      )}
    </section>
  );
}

/** Уже подключено: статус и отключение. */
function Connected({ exchange, onDisconnect }) {
  return (
    <>
      <section className="wu-card p-4 animate-fade-up">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-up/10 text-up">
            <IconCheck size={20} />
          </span>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {exchange.name} подключена{exchange.testnet ? " · testnet" : ""}
            </div>
            <div className="text-[11px] text-slate-500">
              Ключ {exchange.keyMasked} · {new Date(exchange.connectedAt).toLocaleDateString("ru-RU")}
            </div>
          </div>
        </div>
      </section>
      <Notice tone="warn" icon={IconAlert}>
        Демо-режим: ключ проверен только по формату и не отправлялся на сервер. Реальная проверка прав и
        шифрование ключа — на следующем этапе.
      </Notice>
      <Button variant="secondary" className="w-full" onClick={onDisconnect}>
        Отключить биржу
      </Button>
    </>
  );
}

export default function ConnectExchangeScreen({ closeScreen, notify }) {
  const { exchange, connectExchange, disconnectExchange } = useConnections();

  const [exchangeId, setExchangeId] = useState("binance");
  const [apiKey, setApiKey] = useState("");
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [testnet, setTestnet] = useState(true);
  const [noWithdraw, setNoWithdraw] = useState(false);
  const [touched, setTouched] = useState(false);

  const guide = GUIDES[exchangeId];
  const errors = {
    apiKey: validateKey(apiKey, guide.keyLabel),
    secret: validateKey(secret, guide.secretLabel),
    noWithdraw: noWithdraw ? null : "Подтвердите, что вывод выключен",
  };
  const valid = !errors.apiKey && !errors.secret && !errors.noWithdraw;

  const save = () => {
    setTouched(true);
    if (!valid) {
      haptic("medium");
      return;
    }
    connectExchange({ exchangeId, apiKey: apiKey.trim(), testnet: EXCHANGES[exchangeId].testnet && testnet });
    // Секрет не храним: сразу стираем из памяти компонента
    setSecret("");
    setApiKey("");
    hapticSuccess();
    notify(`${EXCHANGES[exchangeId].name} подключена (демо-режим)`);
    closeScreen();
  };

  return (
    <>
      <ScreenHeader title="Подключить биржу" subtitle="API-ключ без права вывода" onBack={closeScreen} />

      <main className="mt-5 space-y-3">
        {exchange ? (
          <Connected
            exchange={exchange}
            onDisconnect={() => {
              disconnectExchange();
              notify("Биржа отключена");
            }}
          />
        ) : (
          <>
            <div className="-mx-4 overflow-x-auto px-4 animate-fade-up [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex gap-2">
                {Object.values(EXCHANGES).map((ex) => {
                  const active = ex.id === exchangeId;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        haptic("light");
                        setExchangeId(ex.id);
                        setTouched(false);
                      }}
                      className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold transition duration-200 active:scale-95 ${
                        active ? "border-accent/60 bg-accent/15 text-slate-900" : "border-line bg-card text-slate-400 hover:border-accent/30 hover:text-slate-800"
                      }`}
                    >
                      {ex.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <Notice icon={IconShield} className="animate-fade-up">
              Деньги остаются на вашем аккаунте {EXCHANGES[exchangeId].name}. Ключ позволяет только видеть баланс и
              выставлять ордера от вашего имени — вывести средства с ним невозможно.
            </Notice>

            <Guide key={exchangeId} guide={guide} testnet={EXCHANGES[exchangeId].testnet && testnet} />

            {/* Форма ключа */}
            <section className="wu-card space-y-3.5 p-4 animate-fade-up" style={{ animationDelay: "120ms" }}>
              <Field
                label={guide.keyLabel}
                placeholder="Вставьте ключ"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                error={touched ? errors.apiKey : undefined}
                inputClassName="font-mono text-[13px]"
              />
              <Field
                label={guide.secretLabel}
                placeholder="Вставьте секрет"
                type={showSecret ? "text" : "password"}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                error={touched ? errors.secret : undefined}
                inputClassName="font-mono text-[13px]"
                right={
                  <button
                    type="button"
                    onClick={() => setShowSecret(!showSecret)}
                    aria-label={showSecret ? "Скрыть" : "Показать"}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    {showSecret ? <IconEyeOff size={17} /> : <IconEye size={17} />}
                  </button>
                }
              />

              {/* Testnet — только у бирж, где он есть */}
              {EXCHANGES[exchangeId].testnet && (
              <button
                type="button"
                role="switch"
                aria-checked={testnet}
                onClick={() => setTestnet(!testnet)}
                className="flex w-full items-center justify-between rounded-xl border border-line/80 px-3.5 py-3 text-left"
              >
                <span>
                  <span className="block text-sm font-medium text-slate-800">Тестовая сеть (testnet)</span>
                  <span className="block text-[11px] text-slate-500">Рекомендуем начать с тестовых средств</span>
                </span>
                <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${testnet ? "bg-accent" : "bg-line"}`}>
                  <span
                    className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      testnet ? "translate-x-[22px]" : "translate-x-0.5"
                    }`}
                  />
                </span>
              </button>
              )}

              {/* Обязательное подтверждение */}
              <label
                className={`flex cursor-pointer gap-3 rounded-xl border px-3.5 py-3 transition ${
                  touched && errors.noWithdraw ? "border-down/60 bg-down/[0.05]" : "border-line/80"
                }`}
              >
                <input
                  type="checkbox"
                  checked={noWithdraw}
                  onChange={(e) => setNoWithdraw(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#3B82F6]"
                />
                <span className="text-[13px] leading-snug text-slate-600">
                  Я подтверждаю, что у ключа <b className="text-slate-900">выключено право вывода средств</b>
                </span>
              </label>

              <Button className="w-full" onClick={save}>
                <IconKey size={18} /> Сохранить ключ
              </Button>
            </section>

            <Notice tone="warn" icon={IconAlert} className="animate-fade-up">
              Сейчас ключ проверяется только по формату и никуда не отправляется. На следующем этапе он будет
              зашифрован на сервере, а сервер сам запросит права ключа у биржи и откажет в подключении, если вывод
              включён.
            </Notice>
          </>
        )}
      </main>
    </>
  );
}
