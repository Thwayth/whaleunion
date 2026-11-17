/** Ожидание готовности UI перед скриншотом (до 10 с). */
import { join } from "node:path";

const SPLASH_PHRASE = "Подключаемся к рынку";

export async function waitScreenReady(
  page,
  { text, textRe, within, allowSkeletonIn = [], noSkeleton = true, timeout = 10_000 } = {},
) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const ok = await page.evaluate(
      ({ text, textRe, within, allowSkeletonIn, noSkeleton, splashPhrase }) => {
        const splash = [...document.querySelectorAll(".fixed.inset-0")].some(
          (el) => el.textContent?.includes(splashPhrase),
        );
        if (splash) return false;

        const app = document.querySelector(".app") || document.querySelector("#root") || document.body;
        if (!app) return false;

        let scopeRoot = app;
        if (within) {
          const picked = within
            .split(",")
            .map((s) => s.trim())
            .map((s) => document.querySelector(s))
            .find(Boolean);
          if (picked) scopeRoot = picked;
        }

        const skNodes = noSkeleton ? [...scopeRoot.querySelectorAll(".sk")] : [];
        for (const el of skNodes) {
          if (el.getAttribute("aria-hidden") === "true") continue;
          const style = getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          const inAllowed = allowSkeletonIn.some((sel) => el.closest(sel));
          if (!inAllowed) return false;
        }

        const bodyText = (within ? scopeRoot?.innerText : document.body.innerText) || "";
        if (text && !bodyText.includes(text)) return false;
        if (textRe && !new RegExp(textRe, "i").test(bodyText)) return false;
        return true;
      },
      { text, textRe, within, allowSkeletonIn, noSkeleton, splashPhrase: SPLASH_PHRASE },
    );

    if (ok) {
      if (within) {
        const loc = page.locator(within).first();
        if (!(await loc.isVisible().catch(() => false))) {
          await page.waitForTimeout(150);
          continue;
        }
      }
      return true;
    }
    await page.waitForTimeout(180);
  }
  return false;
}

export async function captureShot(page, dir, baseName, readyOpts) {
  const ok = await waitScreenReady(page, readyOpts);
  const file = ok ? baseName : `${baseName}--FAIL`;
  await page.screenshot({ path: join(dir, `${file}.png`), fullPage: false });
  return { ok, file };
}