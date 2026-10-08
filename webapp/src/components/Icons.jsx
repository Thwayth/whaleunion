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

// ---- Навигация и экраны этапа 2 ----

export const IconHome = make(
  <>
    <path d="M3 10.5L12 3l9 7.5" />
    <path d="M5 9.5V20h5v-6h4v6h5V9.5" />
  </>
);

export const IconCoins = make(
  <>
    <ellipse cx="9" cy="7" rx="6" ry="3" />
    <path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" />
    <path d="M9 18c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.6-2.4-2.9-5.5-3" />
  </>
);

export const IconTrade = make(
  <>
    <path d="M7 4v16M7 4l-3 3M7 4l3 3" />
    <path d="M17 20V4M17 20l-3-3M17 20l3-3" />
  </>
);

export const IconBack = make(<path d="M15 6l-6 6 6 6" />);
export const IconCopy = make(
  <>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </>
);
export const IconCheck = make(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const IconKey = make(
  <>
    <circle cx="8" cy="15" r="4" />
    <path d="M11 12l8-8M16 7l2 2M14 9l2 2" />
  </>
);
export const IconWallet = make(
  <>
    <path d="M4 7a2 2 0 0 1 2-2h12v4" />
    <rect x="3" y="7" width="18" height="13" rx="2.5" />
    <path d="M16 13.5h2" />
  </>
);
export const IconLock = make(
  <>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </>
);
export const IconAlert = make(
  <>
    <path d="M12 3l9.5 17h-19L12 3z" />
    <path d="M12 10v4M12 17h.01" />
  </>
);
export const IconEye = make(
  <>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </>
);
export const IconEyeOff = make(
  <>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.1 4M6.2 6.2C3.6 8 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.5 4.5-1.2" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </>
);
export const IconExternal = make(
  <>
    <path d="M14 4h6v6M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </>
);
