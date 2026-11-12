import { Logo } from "./Icons";

export default function Splash() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink text-slate-800">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(59,130,246,0.18)_0%,transparent_55%)]" />
      <Logo size={112} />
      <h1 className="relative mt-8 text-2xl font-semibold tracking-[0.28em] text-slate-900">WHALEUNION</h1>
      <p className="relative mt-3 text-sm text-slate-600">Ваш кошелёк. Ваш кит.</p>
      <p className="relative text-sm text-slate-500">Ваши правила.</p>
    </div>
  );
}
