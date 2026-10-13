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

/** Логотип WhaleUnion — хвост кита с сетью, по макету. */
export function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="WhaleUnion">
      <defs>
        <linearGradient id="wu-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1A2332" />
          <stop offset="1" stopColor="#0E1520" />
        </linearGradient>
        <linearGradient id="wu-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#C8D4E8" />
          <stop offset="0.45" stopColor="#6B7A94" />
          <stop offset="1" stopColor="#3D4A60" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#wu-bg)" />
      <rect x="1" y="1" width="62" height="62" rx="15" fill="none" stroke="#2A3548" strokeWidth="1" />
      {/* хвост */}
      <path
        d="M32 46c0-7-.6-11-4-14.5C25 28.5 20.5 27.5 16.5 28.5c2-4 6.5-6 11.5-5 2 .4 3.2 1.4 4 2.8.8-1.4 2-2.4 4-2.8 5-1 9.5 1 11.5 5-4-1-8.5 0-11.5 3C32.6 35 32 39 32 46z"
        fill="url(#wu-metal)"
      />
      {/* сеть */}
      <g stroke="#9BB0C8" strokeWidth="0.6" fill="none" opacity="0.7">
        <path d="M22 18 L28 14 L36 14 L42 18" />
        <path d="M20 26 L24 20 L32 18 L40 20 L44 26" />
        <path d="M18 34 L24 30 L32 28 L40 30 L46 34" />
        <path d="M22 18 L24 20 M28 14 L32 18 M36 14 L32 18 M42 18 L40 20" />
        <path d="M24 20 L24 30 M40 20 L40 30 M32 18 L32 28" />
      </g>
      <g fill="#E8EEF6">
        <circle cx="22" cy="18" r="1.1" />
        <circle cx="28" cy="14" r="1.1" />
        <circle cx="36" cy="14" r="1.1" />
        <circle cx="42" cy="18" r="1.1" />
        <circle cx="24" cy="20" r="0.9" />
        <circle cx="32" cy="18" r="1" />
        <circle cx="40" cy="20" r="0.9" />
        <circle cx="24" cy="30" r="0.9" />
        <circle cx="32" cy="28" r="1" />
        <circle cx="40" cy="30" r="0.9" />
      </g>
    </svg>
  );
}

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
