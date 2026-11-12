import { useEffect, useState } from "react";
import { getTelegramUser } from "../lib/telegram";
import { Logo } from "./Icons";

const userKey = () => {
  const u = getTelegramUser();
  return `wu-seen-${u?.id || "local"}`;
};

function seen() {
  try { return JSON.parse(localStorage.getItem(userKey()) || "{}"); } catch { return {}; }
}
function mark(key) {
  const s = seen();
  s[key] = 1;
  localStorage.setItem(userKey(), JSON.stringify(s));
}

const HOME_SLIDES = [
  {
    title: "WhaleUnion",
    lead: "Закрытая площадка для депозита, торговли и автоматических сетапов.",
    text: "Ваш USDT работает в одном счёте: пополнение, ручная торговля, торговый бот и начисления со скрытых листингов.",
  },
  {
    title: "С чего начать",
    lead: "Сначала депозит, потом инструменты.",
    text: "Откройте кошелёк, выберите сеть TRC20, BEP20 или ERC20 и отправьте любую сумму. Она зачислится на баланс и станет доступна в торговле и боте.",
  },
  {
    title: "Что внутри",
    lead: "Четыре вещи, которыми вы управляете.",
    text: "Кошелёк хранит депозит. Торговля даёт график и сделки. Бот открывает сетапы сам. Скрытые листинги начисляют процент на депозит.",
  },
];

const TAB_GUIDES = {
  assets: {
    title: "Активы",
    lead: "Ваш баланс и монеты.",
    text: "Здесь видно, сколько USDT на счёте, какие монеты есть и включён ли WhaleList. Нажмите «Пополнить», чтобы добавить средства.",
    hint: "Кнопка «Пополнить» → сеть → адрес → перевод",
  },
  trade: {
    title: "Торговля",
    lead: "Фьючерсы и спот по вашему балансу.",
    text: "Выберите пару, сторону и размер. На графике можно приблизить свечи и тапнуть, чтобы поставить тейк.",
    hint: "Пара → график → размер → открыть",
  },
  bot: {
    title: "Торговый бот",
    lead: "Бот берёт маржу из вашего баланса.",
    text: "Выберите сетап или нажмите «Авто-выбор». Бот ведёт сессию, даже если закрыть приложение. После нескольких плюсовых сетапов может предложить усиленный вход.",
    hint: "Сетапы → выбрать → запустить",
  },
};

function Art({ id }) {
  const common = "h-24 w-full rounded-2xl bg-[#10192B]";
  if (id === "assets") {
    return (
      <div className={`${common} flex items-center justify-between px-4`}>
        <div>
          <div className="text-[10px] text-slate-500">USDT</div>
          <div className="text-lg font-semibold">0.00</div>
        </div>
        <div className="rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white">Пополнить</div>
      </div>
    );
  }
  if (id === "trade") {
    return (
      <div className={`${common} flex items-end gap-1 px-4 pb-4`}>
        {[36, 48, 42, 64, 56, 72, 66].map((h, i) => (
          <span key={i} className={`w-3 rounded-sm ${i % 2 ? "bg-down" : "bg-up"}`} style={{ height: h }} />
        ))}
      </div>
    );
  }
  if (id === "bot") {
    return (
      <div className={`${common} flex items-center gap-3 px-4`}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/20 text-lg font-semibold text-accent-soft">B</span>
        <div>
          <div className="text-sm font-semibold">ETHUSDT · SHORT</div>
          <div className="text-[11px] text-slate-500">сессия идёт</div>
        </div>
      </div>
    );
  }
  return (
    <div className={`${common} flex items-center justify-center`}>
      <Logo size={56} />
    </div>
  );
}

function Sheet({ title, lead, text, hint, art, onClose, onMore, moreLabel }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end bg-black/60">
      <div className="w-full rounded-t-3xl bg-[#0F1724] px-4 pb-6 pt-4 text-slate-100">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-700" />
        {art}
        <h2 className="mt-4 text-xl font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-slate-600">{lead}</p>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-400">{text}</p>
        {hint && <p className="mt-3 rounded-xl bg-ink px-3 py-2 text-[12px] text-slate-600">{hint}</p>}
        <div className="mt-4 grid gap-2">
          {onMore && (
            <button type="button" onClick={onMore} className="w-full rounded-2xl border border-line py-3 text-sm font-medium text-slate-700">
              {moreLabel || "Подробнее"}
            </button>
          )}
          <button type="button" onClick={onClose} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white">
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState(false);
  const slide = HOME_SLIDES[step];

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#0B1120] text-slate-100">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <span className="text-xs uppercase tracking-[0.2em] text-slate-500">WhaleUnion</span>
        <button type="button" onClick={onDone} className="text-xs text-slate-500">Пропустить</button>
      </div>
      {!details ? (
        <div className="flex flex-1 flex-col px-4 pb-6">
          <div className="mt-6 flex justify-center"><Logo size={72} /></div>
          <div className="mt-6">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-accent-soft">Первый вход</p>
            <h1 className="mt-2 text-3xl font-semibold">{slide.title}</h1>
            <p className="mt-3 text-base text-slate-700">{slide.lead}</p>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">{slide.text}</p>
          </div>
          <div className="mt-auto space-y-3">
            <div className="flex gap-1.5">
              {HOME_SLIDES.map((_, i) => (
                <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-slate-800"}`} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => (step < HOME_SLIDES.length - 1 ? setStep(step + 1) : setDetails(true))}
              className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white"
            >
              {step < HOME_SLIDES.length - 1 ? "Дальше" : "Подробнее"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <h1 className="text-2xl font-semibold">Как пользоваться</h1>
          <p className="text-sm text-slate-400">Коротко по главным инструментам.</p>
          {Object.entries(TAB_GUIDES).map(([id, g]) => (
            <section key={id} className="wu-card overflow-hidden">
              <Art id={id} />
              <div className="px-4 py-3">
                <h2 className="text-sm font-semibold">{g.title}</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{g.text}</p>
              </div>
            </section>
          ))}
          <button type="button" onClick={onDone} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white">
            Открыть счёт
          </button>
        </div>
      )}
    </div>
  );
}

export function TabGuide({ id }) {
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const s = seen();
    if (!s[id]) setOpen(true);
  }, [id]);
  if (!open) return null;
  const g = TAB_GUIDES[id];
  if (!g) return null;
  const close = () => { mark(id); setOpen(false); };
  if (more) {
    return (
      <Sheet
        title={g.title}
        lead={g.lead}
        text={g.text}
        hint={g.hint}
        art={<Art id={id} />}
        onClose={close}
      />
    );
  }
  return (
    <Sheet
      title={g.title}
      lead={g.lead}
      text={g.text}
      art={<Art id={id} />}
      onClose={close}
      onMore={() => setMore(true)}
      moreLabel="Как нажимать"
    />
  );
}
