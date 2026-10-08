/** Заглушка на время первой загрузки — повторяет сетку экрана. */
const Block = ({ className }) => (
  <div className={`relative overflow-hidden rounded-2xl bg-card ${className}`}>
    <div className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
  </div>
);

export default function Skeleton() {
  return (
    <div className="space-y-3">
      <Block className="h-[214px] rounded-3xl" />
      <div className="grid grid-cols-3 gap-2.5">
        <Block className="h-[104px]" />
        <Block className="h-[104px]" />
        <Block className="h-[104px]" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Block className="h-[66px]" />
        <Block className="h-[66px]" />
        <Block className="h-[66px]" />
        <Block className="h-[66px]" />
      </div>
      <Block className="h-72" />
    </div>
  );
}
