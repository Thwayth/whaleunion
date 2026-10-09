import { BOT_LEGEND_MORE, BOT_LEGEND_SHORT } from "../lib/botLegend";

export default function BotLegend({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-ink text-slate-100">
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <button type="button" onClick={onClose} className="text-lg text-slate-300" aria-label="Назад">‹</button>
        <h1 className="flex-1 text-lg font-semibold">Подробнее</h1>
        <span className="rounded-full bg-amber-200/90 px-2.5 py-1 text-[11px] font-semibold text-amber-950">Демо-легенда</span>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        {BOT_LEGEND_MORE.map((block) => (
          <section key={block.title} className="wu-card px-4 py-4">
            <h2 className="text-sm font-semibold">{block.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{block.text}</p>
          </section>
        ))}
      </div>
      <div className="px-4 pb-5 pt-2">
        <button type="button" onClick={onClose} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white">Понятно</button>
      </div>
    </div>
  );
}

export function BotIntro({ onClose, onMore }) {
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-ink text-slate-100">
      <header className="px-4 pb-2 pt-6 text-center">
        <h1 className="text-2xl font-semibold">Как работает бот</h1>
        <span className="mt-3 inline-block rounded-full bg-amber-200/90 px-3 py-1 text-[11px] font-semibold text-amber-950">Демо-легенда</span>
      </header>
      <div className="flex-1 px-4 pt-4">
        <section className="wu-card px-4 py-4 text-sm leading-relaxed text-slate-300">
          {BOT_LEGEND_SHORT.map((line) => <p key={line} className="mt-2 first:mt-0">{line}</p>)}
        </section>
        <button type="button" onClick={onMore} className="mt-4 block w-full text-center text-sm font-medium text-accent-soft underline">Подробнее</button>
      </div>
      <div className="px-4 pb-5">
        <button type="button" onClick={onClose} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white">Понятно</button>
      </div>
    </div>
  );
}
