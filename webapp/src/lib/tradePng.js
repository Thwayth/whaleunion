export function tradePng(trade) {
  const w = 1080;
  const h = 720;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0B0E14";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#C9D1D9";
  ctx.font = "700 42px sans-serif";
  ctx.fillText("WHALE UNION", 90, 78);
  ctx.font = "500 16px sans-serif";
  ctx.fillStyle = "#8B949E";
  ctx.fillText("INSTITUTIONAL EXCHANGE", 92, 104);

  const side = String(trade.side || "").toLowerCase();
  const long = side === "long" || side === "лонг";
  const pct = Number(trade.pct ?? (trade.margin ? (trade.pnl / trade.margin) * 100 : 0));
  const up = pct >= 0;
  const color = up ? "#22C55E" : "#EF4444";

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 42px sans-serif";
  ctx.fillText(String(trade.symbol || "BTCUSDT").replace("-", ""), 70, 250);
  ctx.fillStyle = color;
  ctx.fillText(long ? "Лонг" : "Шорт", 360, 250);
  ctx.fillStyle = "#F8FAFC";
  ctx.fillText(`${trade.leverage || 1}x`, 530, 250);

  ctx.fillStyle = color;
  ctx.font = "800 108px sans-serif";
  ctx.fillText(`${up ? "+" : ""}${pct.toFixed(2)}%`, 70, 390);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 28px sans-serif";
  ctx.fillText("Цена входа", 70, 490);
  ctx.fillText("Цена выхода", 70, 545);
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 30px sans-serif";
  ctx.fillText(String(trade.entry ?? "—"), 280, 490);
  ctx.fillText(String(trade.exit ?? "—"), 290, 545);

  const points = spark(trade);
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  points.forEach((y, i) => {
    const x = 620 + (i / (points.length - 1)) * 390;
    const py = 180 + y * 360;
    if (i === 0) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  });
  ctx.stroke();
  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(1010, 180 + last * 360, 10, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#64748B";
  ctx.font = "400 20px sans-serif";
  ctx.fillText(`Расчёт по ценам сделки с плечом ${trade.leverage || 1}x`, 70, 640);
  ctx.fillText(`Сделка от ${trade.time || new Date().toISOString().slice(0, 16).replace("T", " ")} · WhaleUnion`, 70, 672);
  return canvas.toDataURL("image/png");
}

function spark(trade) {
  const seed = Number(String(trade.id || Date.now()).replace(/\D/g, "").slice(-6)) || 7;
  const rnd = mulberry(seed);
  const up = Number(trade.pct ?? trade.pnl ?? 1) >= 0;
  const pts = [];
  let y = 0.55;
  for (let i = 0; i < 28; i++) {
    y += (rnd() - (up ? 0.42 : 0.58)) * 0.12;
    y = Math.min(0.9, Math.max(0.1, y));
    pts.push(y);
  }
  pts[pts.length - 1] = up ? 0.12 : 0.88;
  return pts;
}

function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function openTradePng(trade) {
  const url = tradePng(trade);
  const win = window.open();
  if (win) win.document.write(`<img src="${url}" style="width:100%;background:#0B0E14" />`);
}
