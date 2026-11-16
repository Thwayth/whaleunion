/** Скелетон ↔ контент: crossfade 200 ms, без сдвига layout. */
export default function AsyncCrossfade({ loading, skeleton, children, ready }) {
  const showSkeleton = loading && !ready;
  return (
    <div className="async-xfade">
      <div className={`async-xfade__layer${showSkeleton ? " async-xfade__layer--in" : ""}`} aria-hidden={!showSkeleton}>
        {skeleton}
      </div>
      <div className={`async-xfade__layer${!showSkeleton ? " async-xfade__layer--in" : ""}`} aria-hidden={showSkeleton}>
        {children}
      </div>
    </div>
  );
}