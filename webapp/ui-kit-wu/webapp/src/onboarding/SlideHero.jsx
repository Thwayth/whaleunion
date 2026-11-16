import { Logo } from "../components/Icons.jsx";
import { getCachedSlideImageUrl } from "./preloadOnboardingImages.js";
import { ONBOARDING_SLIDES as SLIDES } from "./content/slides.js";

const BG = "#0a0e17";

const HERO_IMG_CLASS =
  "onboarding-hero-img pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_35%]";

function FallbackScene({ id }) {
  return (
    <div className="relative z-[1] flex h-full items-center justify-center opacity-95">
      <Logo size={id === "welcome" ? 72 : 56} />
    </div>
  );
}

/** Все кадры в DOM — переключение opacity без повторной загрузки. */
export default function SlideHero({ activeId, imagesReady, reduceMotion = false }) {
  return (
    <div
      className="relative -mx-4 h-[min(42vh,340px)] min-h-[200px] max-h-[360px] shrink-0 overflow-hidden"
      style={{ backgroundColor: BG }}
      aria-hidden
    >
      {SLIDES.map((s) => {
        const src = getCachedSlideImageUrl(s.id);
        if (!src) return null;
        const active = s.id === activeId;
        return (
          <img
            key={s.id}
            src={src}
            alt=""
            className={`${HERO_IMG_CLASS} ${reduceMotion ? "" : "transition-opacity duration-150"} ${active ? "opacity-100 z-[1]" : "opacity-0 z-0"}`}
            loading="eager"
            decoding="sync"
            fetchPriority={s.id === "welcome" ? "high" : "auto"}
            draggable={false}
          />
        );
      })}
      {!getCachedSlideImageUrl(activeId) ? <FallbackScene id={activeId} /> : null}
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        style={{
          background: `linear-gradient(180deg, rgba(10,14,23,0.05) 0%, rgba(10,14,23,0.25) 50%, ${BG} 88%)`,
        }}
      />
    </div>
  );
}
