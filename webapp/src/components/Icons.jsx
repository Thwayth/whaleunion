// Набор иконок (inline SVG, без внешних зависимостей). Цвет — currentColor.

const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const make = (paths) =>
  function Icon({ className = "", size = 20 }) {
    return (
      <svg {...base} width={size} height={size} className={className} aria-hidden="true">
        {paths}
      </svg>
    );
  };

export const IconRefresh = make(
  <>
    <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
    <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
    <path d="M21 3v5h-5M3 21v-5h5" />
  </>
);

export const IconStrategy = make(
  <>
    <path d="M3 17l5-5 4 4 8-8" />
    <path d="M15 8h5v5" />
  </>
);

export const IconLink = make(
  <>
    <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
    <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
  </>
);

export const IconSupport = make(
  <>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    <path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01" />
  </>
);

export const IconLayers = make(
  <>
    <path d="M12 3l9 5-9 5-9-5 9-5z" />
    <path d="M3 13l9 5 9-5" />
  </>
);

export const IconActivity = make(<path d="M3 12h4l3 7 4-14 3 7h4" />);

export const IconClock = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>
);

export const IconArrowUp = make(<path d="M7 17L17 7M9 7h8v8" />);
export const IconArrowDown = make(<path d="M7 7l10 10M17 9v8H9" />);
export const IconChevron = make(<path d="M9 6l6 6-6 6" />);

export const IconShield = make(
  <>
    <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" />
    <path d="M9 12l2 2 4-4" />
  </>
);

/** Логотип WhaleUnion: хвост кита на градиентном знаке. */
export function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-label="WhaleUnion">
      <defs>
        <linearGradient id="wu-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#wu-g)" />
      <path
        d="M20 31c0-5.2-.4-7.6-2.6-9.8-2-2-5.3-2.6-8-2 1.3-2.7 4.6-4 7.9-3.3 1.3.3 2.1 1 2.7 2 .6-1 1.4-1.7 2.7-2 3.3-.7 6.6.6 7.9 3.3-2.7-.6-6 0-8 2-2.2 2.2-2.6 4.6-2.6 9.8z"
        fill="#fff"
      />
      <path d="M8 11.5c2.67-1.5 5.33-1.5 8 0s5.33 1.5 8 0 5.33-1.5 8 0" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}
