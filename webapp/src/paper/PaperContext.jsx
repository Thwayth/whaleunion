// Состояние Paper Trading: тренировочный портфель, позиции, история.
// Хранится только в браузере пользователя (localStorage), на сервер не уходит.
// Здесь же — общий «тик» демо-цен: все экраны берут цену на один и тот же момент `now`.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { MODE, PaperError, evaluateTriggers, initialState, portfolioValue, runPaperOperation, sanitizeState } from "./services";

const STORAGE_KEY = "wu.paper.v2";
const TICK_MS = 2000;

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? sanitizeState(JSON.parse(raw)) : null;
    if (parsed) return parsed;
  } catch {
    /* хранилище недоступно или данные испорчены — начинаем заново */
  }
  return initialState();
}

const Ctx = createContext(null);

export function PaperProvider({ children }) {
  const [state, setState] = useState(load);
  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [lastAuto, setLastAuto] = useState(null); // последняя автозакрытая позиция (TP/SL/ликвидация)

  // Сохранение
  useEffect(() => {
    stateRef.current = state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* без сохранения — портфель живёт до перезагрузки */
    }
  }, [state]);

  // Тик цен + автозакрытие позиций по TP/SL/ликвидации
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const cur = stateRef.current;
      if (!cur.positions.length || busyRef.current) return;
      const next = evaluateTriggers(cur, t);
      if (next !== cur) {
        stateRef.current = next;
        setState(next);
        setLastAuto({ ...next.history[0], seenAt: t });
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  /**
   * Выполнить paper-операцию. Возвращает { ok, record } или { ok: false, error }.
   * Повторные вызовы во время выполнения игнорируются (защита от двойного клика).
   */
  const run = useCallback(async (op, input = {}) => {
    if (busyRef.current) return { ok: false, error: null, ignored: true };
    busyRef.current = true;
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 420)); // только чтобы показать состояние загрузки
      const t = Date.now();
      const next = runPaperOperation(MODE, op, stateRef.current, { ...input, now: t });
      stateRef.current = next;
      setState(next);
      setNow(t);
      return { ok: true, record: next.history[0] };
    } catch (e) {
      return { ok: false, error: e instanceof PaperError ? e.message : "Не удалось выполнить симуляцию" };
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const value = useMemo(() => {
    const v = portfolioValue(state, now);
    return {
      mode: MODE,
      now,
      holdings: state.holdings,
      positions: state.positions,
      history: state.history,
      ...v,
      busy,
      run,
      lastAuto,
    };
  }, [state, now, busy, run, lastAuto]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePaper() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePaper вне PaperProvider");
  return ctx;
}
