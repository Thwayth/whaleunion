import { useCallback, useEffect, useState } from "react";
import { getNativeBalance } from "../lib/wallet";

/** Нативный баланс подключённого кошелька (публичный RPC, только чтение). */
export function useWalletBalance(wallet) {
  const [state, setState] = useState({ amount: null, loading: false, error: null });

  const load = useCallback(async () => {
    if (!wallet) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const amount = await getNativeBalance(wallet.address, wallet.chainId);
      setState({ amount, loading: false, error: null });
    } catch (e) {
      setState({ amount: null, loading: false, error: e.message || "Не удалось получить баланс" });
    }
  }, [wallet]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}
