import { Logo } from "./Icons";

/** Короткий splash (Tailwind), скрывается в App через ~1.7 с. */
export default function Splash() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0B1120] text-slate-100">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#1e3a5f_0%,transparent_55%)] opacity-50" />
      <Logo size={112} />
      <h1 className="relative mt-8 text-2xl font-semibold tracking-[0.28em] text-white">WHALEUNION</h1>
      <p className="relative mt-3 text-sm text-slate-300">Ваш кошелёк. Ваш кит.</p>
      <p className="relative text-sm text-slate-400">Ваши правила.</p>
    </div>
  );
}