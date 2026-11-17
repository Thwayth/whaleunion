/** Обёртка вкладки: без transform на корне (не ломает position:fixed). Неактивные вкладки не в DOM — переключение unmount в App.jsx (ветка tab→content). */
export default function TabContentTransition({ activeKey, children, className = "", fill = false, quiet = false }) {
  const cls = [
    "tab-pane-root",
    fill ? "tab-pane-fill" : "",
    quiet ? "tab-pane-quiet" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const innerCls = ["tab-pane-motion", fill ? "tab-pane-fill-inner" : ""].filter(Boolean).join(" ");
  return (
    <div className={cls} data-tab={activeKey}>
      <div className={innerCls}>{children}</div>
    </div>
  );
}