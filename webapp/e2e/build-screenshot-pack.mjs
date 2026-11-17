/**
 * ZIP + сетки ocean-grid.png / mono-grid.png
 */
import { readdir, readFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outRoot = join(root, "screenshots-pre-merge");
const zipPath = join(root, "screenshots-pre-merge.zip");

const LABELS = {
  "00-consent": "Согласие",
  "01-home": "Главная",
  "02-assets": "Активы",
  "03-trade-futures": "Торговля · фьючерсы",
  "03b-orderbook": "Стакан",
  "04-trade-spot": "Спот",
  "05-order-sheet-market-long": "Ордер · рыночный",
  "06-order-sheet-limit": "Ордер · лимитный",
  "07-pair-sheet": "Выбор пары",
  "08-dock-positions": "Позиции",
  "08b-close-position-sheet": "Закрытие позиции",
  "09-wallet": "Кошелёк",
  "10-deposit-sheet": "Пополнение",
  "11-withdraw-sheet": "Вывод",
  "12-referral": "Рефералы",
  "13-profile": "Профиль",
  "14-guide": "Справка / гид",
  "15-onboarding-slide-0": "Обучение · слайд 1",
  "15-onboarding-slide-1": "Обучение · слайд 2",
  "15-onboarding-slide-2": "Обучение · слайд 3",
  "16-bot-screen": "Торговый бот",
  "17-legal": "Документы",
  "18-terms-accrual": "Условия начисления",
  "19-share-card": "Поделиться",
};

function baseKey(filename) {
  return filename.replace(/\.png$/i, "").replace(/--FAIL$/i, "");
}

function sortKey(name) {
  const base = baseKey(name);
  const m = base.match(/^(\d+[a-z]?)/);
  const num = m ? m[1].replace(/(\d+)([a-z]?)/, (_, d, l) => `${d.padStart(3, "0")}${l || " "}`) : "999";
  return `${num}-${base}`;
}

async function listPngs(themeDir) {
  const files = await readdir(themeDir);
  return files.filter((f) => f.endsWith(".png")).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

async function buildGrid(theme) {
  const dir = join(outRoot, theme);
  const files = await listPngs(dir);
  const COLS = 4;
  const THUMB_W = 195;
  const THUMB_H = Math.round((844 / 390) * THUMB_W);
  const PAD = 16;
  const LABEL_H = 36;
  const cellW = THUMB_W + PAD * 2;
  const cellH = THUMB_H + LABEL_H + PAD * 2;
  const rows = Math.ceil(files.length / COLS);
  const width = COLS * cellW;
  const height = rows * cellH + 48;

  const composites = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = col * cellW + PAD;
    const y = row * cellH + PAD + 48;
    const buf = await readFile(join(dir, file));
    const thumb = await sharp(buf).resize(THUMB_W, THUMB_H, { fit: "cover" }).png().toBuffer();
    composites.push({ input: thumb, left: x, top: y });

    const key = baseKey(file);
    const fail = file.includes("--FAIL");
    const label = (LABELS[key] || key) + (fail ? " · FAIL" : "");
    const fill1 = fail ? "#f87171" : "#e2e8f0";
  const labelXml = escapeXml(label);
    const fileXml = escapeXml(file);
    const svg = Buffer.from(
      `<svg width="${cellW - PAD}" height="${LABEL_H}" xmlns="http://www.w3.org/2000/svg">` +
        `<text x="0" y="14" font-family="Arial,sans-serif" font-size="11" fill="${fill1}">${labelXml}</text>` +
        `<text x="0" y="30" font-family="Arial,sans-serif" font-size="9" fill="#94a3b8">${fileXml}</text>` +
        `</svg>`,
    );
    composites.push({ input: svg, left: x, top: y + THUMB_H + 6 });
  }

  const title = Buffer.from(
    `<svg width="${width}" height="40" xmlns="http://www.w3.org/2000/svg">
      <text x="16" y="28" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#f8fafc">WhaleUnion · theme: ${theme}</text>
    </svg>`,
  );

  const bg = await sharp({
    create: { width, height, channels: 4, background: { r: 11, g: 17, b: 32, alpha: 1 } },
  })
    .composite([{ input: title, left: 0, top: 4 }, ...composites])
    .png()
    .toBuffer();

  await sharp(bg).toFile(join(outRoot, `${theme}-grid.png`));
  console.log(`Grid → ${theme}-grid.png (${files.length} shots)`);
}

function escapeXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

function zipOut() {
  const dest = zipPath.replace(/'/g, "''");
  const src = outRoot.replace(/'/g, "''");
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${src}\\*' -DestinationPath '${dest}' -Force"`,
    { stdio: "inherit" },
  );
  console.log(`ZIP → ${zipPath}`);
}

async function main() {
  for (const theme of ["ocean", "mono"]) {
    await buildGrid(theme);
  }
  zipOut();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});