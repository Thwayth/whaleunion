/** Всплывающее уведомление внизу экрана. */
export default function Toast({ message, raised = false }) {
  if (!message) return null;
  return (
    <div
      key={message.id}
      role="status"
      className={`toast-motion fixed ${raised ? "bottom-[calc(env(safe-area-inset-bottom)+84px)]" : "bottom-[calc(env(safe-area-inset-bottom)+84px)]"} left-1/2 z-50 w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl border border-line bg-[var(--s1)] px-4 py-3 text-center text-sm text-[var(--tx)] shadow-2xl backdrop-blur`}
    >
      {message.text}
    </div>
  );
}
