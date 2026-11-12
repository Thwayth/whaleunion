/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        /* Светлая тема по макету: мягкий голубо-серый фон, белые карточки */
        ink: "#EEF2F8",
        card: "#FFFFFF",
        line: "#D5DEEA",
        accent: { DEFAULT: "#3B82F6", soft: "#2563EB" },
        up: "#22C55E",
        down: "#EF4444",
      },
      fontFamily: {
        sans: ["DM Sans", "Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        "toast-in": {
          "0%": { opacity: "0", transform: "translate(-50%, 12px)" },
          "100%": { opacity: "1", transform: "translate(-50%, 0)" },
        },
        pop: {
          "0%": { opacity: "0", transform: "scale(0.6)" },
          "60%": { opacity: "1", transform: "scale(1.08)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "sheet-in": {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        pulseDot: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        shimmer: "shimmer 1.1s ease-in-out infinite",
        "toast-in": "toast-in 0.25s ease-out both",
        "pulse-dot": "pulseDot 1.8s ease-in-out infinite",
        pop: "pop 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        "sheet-in": "sheet-in 0.3s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
      boxShadow: {
        glow: "0 8px 28px -12px rgba(59,130,246,0.35)",
        card: "0 4px 18px -8px rgba(15,23,42,0.12)",
      },
    },
  },
  plugins: [],
};
