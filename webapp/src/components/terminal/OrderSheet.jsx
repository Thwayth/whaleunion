import { useEffect } from "react";
import { closingConfirmation, showBackButton } from "../../lib/telegram";
import FuturesOrderPanel from "./FuturesOrderPanel";

export default function OrderSheet({ open, side, onClose, pair, notify, bookPick }) {
  useEffect(() => {
    closingConfirmation(open);
    if (!open) return undefined;
    return showBackButton(onClose);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55" role="dialog" aria-modal="true">
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-2xl border-t border-line bg-[#0F172A] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-600" />
        <div className="p-3">
          <FuturesOrderPanel pair={pair} notify={notify} bookPick={bookPick} initialSide={side} embedded />
        </div>
      </div>
    </div>
  );
}
