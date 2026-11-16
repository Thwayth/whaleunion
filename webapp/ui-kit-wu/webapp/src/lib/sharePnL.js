/** Canvas-карточка PnL для шеринга. */

export async function renderPnLCard({
  symbol,
  side,
  leverage,
  roePct,
  entry,
  exit,
  pnlUsdt,
  referralLink = "https://t.me/WhaleUnionBot",
}) {
  const w = 720;
  const h = 960;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const up = "#22C55E";
  const down = "#EF4444";
  const positive = Number(pnlUsdt) >= 0;

  ctx.fillStyle = "#0B1120";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(40, 40, w - 80, h - 80);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "28px sans-serif";
  ctx.fillText("WhaleUnion", 64, 100);
  ctx.font = "36px sans-serif";
  ctx.fillStyle = "#F8FAFC";
  ctx.fillText(`${symbol} · ${side} ${leverage}×`, 64, 160);

  ctx.font = "bold 96px sans-serif";
  ctx.fillStyle = positive ? up : down;
  const roeStr = `${roePct > 0 ? "+" : ""}${Number(roePct).toFixed(2)}%`;
  ctx.fillText(roeStr, 64, 320);

  ctx.font = "32px sans-serif";
  ctx.fillStyle = "#CBD5E1";
  ctx.fillText(`PnL ${Number(pnlUsdt).toFixed(2)} USDT`, 64, 400);
  ctx.fillText(`Вход ${entry} → ${exit}`, 64, 460);

  ctx.font = "24px sans-serif";
  ctx.fillStyle = "#64748B";
  ctx.fillText(referralLink, 64, h - 120);

  return canvas.toDataURL("image/png");
}

export async function sharePnLImage(dataUrl) {
  const tg = window.Telegram?.WebApp;
  if (tg?.shareToStory) {
    try {
      tg.shareToStory(dataUrl, { text: "WhaleUnion · торговля" });
      return true;
    } catch {
      /* fallthrough */
    }
  }
  if (navigator.share && navigator.canShare?.({ files: [] })) {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], "pnl.png", { type: "image/png" });
      await navigator.share({ files: [file], title: "WhaleUnion PnL" });
      return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}
