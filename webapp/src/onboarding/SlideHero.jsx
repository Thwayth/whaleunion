import { useEffect, useState } from "react";
import { Logo } from "../components/Icons.jsx";

const BG = "#0a0e17";

const SCENES = {
  welcome: { particles: 12, accent: "rgba(59,130,246,0.35)" },
  wallet: { particles: 8, accent: "rgba(16,185,129,0.25)" },
  chart: { particles: 10, accent: "rgba(59,130,246,0.3)" },
  trade: { particles: 10, accent: "rgba(34,197,94,0.2)" },
  risk: { particles: 14, accent: "rgba(99,102,241,0.35)" },
  positions: { particles: 9, accent: "rgba(148,163,184,0.25)" },
  bot: { particles: 10, accent: "rgba(59,130,246,0.32)" },
  more: { particles: 11, accent: "rgba(59,130,246,0.28)" },
};

function imageCandidates(id) {
  if (id === "positions") {
    return [`/onboarding/${id}.png`, `/onboarding/${id}.jpg`, `/onboarding/${id}.webp`];
  }
  return [`/onboarding/${id}.jpg`, `/onboarding/${id}.webp`, `/onboarding/${id}.png`];
}

function FallbackScene({ id }) {
  const cfg = SCENES[id] || SCENES.welcome;
  return (
    <>
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{
          background: `radial-gradient(ellipse 80% 60% at 50% 0%, ${cfg.accent}, transparent 65%), linear-gradient(180deg, transparent 55%, ${BG} 100%)`,
        }}
      />
      {Array.from({ length: cfg.particles }).map((_, i) => (
        <span
          key={i}
          className="pointer-events-none absolute h-1 w-1 rounded-full bg-white/30 animate-pulse"
          style={{
            left: `${8 + (i * 37) % 84}%`,
            top: `${12 + (i * 23) % 70}%`,
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
      <div className="relative z-[1] opacity-95 drop-shadow-[0_0_28px_rgba(148,163,184,0.4)]">
        <Logo size={id === "welcome" ? 80 : 64} />
      </div>
    </>
  );
}

export default function SlideHero({ id, step, reduceMotion }) {
  const [loaded, setLoaded] = useState(false);
  const [imgSrc, setImgSrc] = useState(null);

  useEffect(() => {
    if (reduceMotion) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    const t = requestAnimationFrame(() => setLoaded(true));
    return () => cancelAnimationFrame(t);
  }, [id, step, reduceMotion]);

  useEffect(() => {
    let cancelled = false;
    const urls = imageCandidates(id);
    const tryNext = (i) => {
      if (cancelled || i >= urls.length) {
        if (!cancelled) setImgSrc(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        if (!cancelled) setImgSrc(urls[i]);
      };
      img.onerror = () => tryNext(i + 1);
      img.src = urls[i];
    };
    tryNext(0);
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div
      className={`relative -mx-4 h-[min(48vh,400px)] min-h-[220px] shrink-0 overflow-hidden transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
      style={{ backgroundColor: BG }}
      aria-hidden
    >
      {imgSrc ? (
        <img src={imgSrc} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />
      ) : (
        <FallbackScene id={id} />
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(180deg, rgba(10,14,23,0.15) 0%, rgba(10,14,23,0.35) 45%, ${BG} 92%)`,
        }}
      />
    </div>
  );
}
