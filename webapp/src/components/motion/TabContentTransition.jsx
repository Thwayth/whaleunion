/** Обёртка вкладки: контент всегда opacity 1, лёгкий сдвиг только при motion. */
export default function TabContentTransition({ activeKey, children }) {
  return (
    <div key={activeKey} className="tab-pane-root" data-app-scroll="main">
      {children}
    </div>
  );
}