import { Logo } from "./Icons";

export default function Splash() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0B1B3A] text-slate-100">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#2563EB_0%,transparent_55%)] opacity-40" />
      <Logo size={88} />
      <h1 className="relative mt-8 text-2xl font-semibold tracking-[0.28em] text-white">WHALEUNION</h1>
      <p className="relative mt-3 text-sm text-blue-100">Ваш кошелёк. Ваш кит.</p>
      <p className="relative text-sm text-blue-200/70">Ваши правила.</p>
    </div>
  );
}
