/** Обёртка вкладки: контент всегда opacity 1, лёгкий сдвиг только при motion. */
export default function TabContentTransition({ activeKey, children, className = "", fill = false, quiet = false }) {
  const cls = [
    "tab-pane-root",
    fill ? "tab-pane-fill" : "",
    quiet ? "tab-pane-quiet" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div key={activeKey} className={cls} data-app-scroll={fill ? undefined : "main"}>
      {children}
    </div>
  );
}