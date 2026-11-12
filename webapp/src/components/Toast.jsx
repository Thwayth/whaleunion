/** Всплывающее уведомление внизу экрана. */
export default function Toast({ message, raised = false }) {
  if (!message) return null;
  return (
    <div
      key={message.id}
      role="status"
      className={`fixed ${raised ? "bottom-[calc(env(safe-area-inset-bottom)+84px)]" : "bottom-[calc(env(safe-area-inset-bottom)+20px)]"} left-1/2 z-50 w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl border border-line bg-card/95 px-4 py-3 text-center text-sm text-slate-800 shadow-card backdrop-blur animate-toast-in`}
    >
      {message.text}
    </div>
  );
}
