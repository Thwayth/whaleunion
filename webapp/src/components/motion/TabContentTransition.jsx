/** Обёртка контента вкладки: fade + translateY 8px → 0. */
export default function TabContentTransition({ activeKey, children }) {
  return (
    <div key={activeKey} className="tab-pane-enter" data-app-scroll="main">
      {children}
    </div>
  );
}