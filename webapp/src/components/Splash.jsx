export default function Splash() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black text-slate-100">
      <div className="relative grid h-28 w-28 place-items-center">
        <span className="absolute inset-0 rounded-full border border-white/10" />
        <span className="absolute inset-3 rounded-full border border-white/15" />
        <span className="absolute inset-6 rounded-full border border-white/20" />
        <span className="text-4xl text-[#d7ebe3]">🐋</span>
      </div>
      <h1 className="mt-10 text-3xl font-light tracking-[0.45em] text-[#d7ebe3]">WHALEUNION</h1>
      <p className="mt-4 text-center text-sm text-slate-400">Ваш кошелёк. Ваш кит.</p>
      <p className="text-center text-sm text-slate-500">Ваши правила.</p>
    </div>
  );
}
