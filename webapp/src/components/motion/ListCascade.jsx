import { useMemo } from "react";

const seen = new Set();

/** Каскад до 6 карточек, один раз за сессию на id. */
export function useListCascade(sessionId) {
  return useMemo(() => {
    const done = seen.has(sessionId);
    return {
      wrapProps: done ? {} : { className: "list-cascade" },
      itemStyle: (index) =>
        done || index > 5
          ? undefined
          : { ["--cascade-delay"]: `${index * 40}ms` },
    };
  }, [sessionId]);
}

export function markCascadeSeen(sessionId) {
  seen.add(sessionId);
}