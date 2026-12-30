import { getScoreColor } from "@/components/dashboard/dashboard-helpers";
import type { RewindData } from "@/components/rewind/rewind-helpers";

// ---------------------------------------------------------------------------
// Shareable rewind card
//
// Draws a story-sized (1080x1920, 9:16) image of someone's year onto a canvas:
// the year, their username, a heatmap of every day, and six headline stats.
// It never includes notes - those are private, and a card gets posted
// anywhere. Drawn with the plain Canvas 2D API so there's no extra package and
// nothing leaves the browser until the user shares it themselves.

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;
export const SHARE_CARD_URL = "trackmylife.live";

const PAD = 80;
const MUTED_CELL = "rgba(255,255,255,0.08)";

type ShareCardInput = {
  data: RewindData;
  username: string;
  /** entry_date -> score, for the heatmap. Only the rewind year's days are read. */
  scores: Map<string, number>;
  /** CSS font-family list to draw with, e.g. the page's own font. */
  fontFamily: string;
};

function font(weight: number, size: number, family: string): string {
  return `${weight} ${size}px ${family}`;
}

/** Shrinks the font until `text` fits in `maxWidth`. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxWidth: number) {
  let current = size;
  ctx.font = font(weight, current, family);
  while (current > 12 && ctx.measureText(text).width > maxWidth) {
    current -= 2;
    ctx.font = font(weight, current, family);
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, hexWithAlpha(color, alpha));
  gradient.addColorStop(1, hexWithAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
}

function hexWithAlpha(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthLabel(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, { month: "short" });
}

function weekdayLabel(weekday: number): string {
  return new Date(2023, 0, 1 + weekday).toLocaleDateString(undefined, { weekday: "long" });
}

/** The app's year view: 12 small month grids, here 6 across and 2 down. Returns the height used. */
function drawHeatmap(ctx: CanvasRenderingContext2D, top: number, year: number, scores: Map<string, number>, family: string): number {
  const columns = 6;
  const gapX = 22;
  const blockWidth = (SHARE_CARD_WIDTH - PAD * 2 - gapX * (columns - 1)) / columns;
  const pitch = blockWidth / 6; // at most 6 week-columns in a month
  const cell = pitch - 4;
  const labelHeight = 40;
  const blockHeight = labelHeight + pitch * 7;
  const gapY = 30;

  for (let month = 0; month < 12; month += 1) {
    const left = PAD + (month % columns) * (blockWidth + gapX);
    const blockTop = top + Math.floor(month / columns) * (blockHeight + gapY);

    ctx.font = font(600, 24, family);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.textBaseline = "top";
    ctx.fillText(monthLabel(year, month), left, blockTop);

    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const index = firstDow + day - 1;
      const x = left + Math.floor(index / 7) * pitch;
      const y = blockTop + labelHeight + (index % 7) * pitch;
      const score = scores.get(dateKey(year, month, day));
      ctx.fillStyle = score ? getScoreColor(score) : MUTED_CELL;
      ctx.beginPath();
      ctx.roundRect(x, y, cell, cell, 4);
      ctx.fill();
    }
  }

  return blockHeight * 2 + gapY;
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  value: string,
  family: string,
  valueColor = "#ffffff"
) {
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 28);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textBaseline = "top";
  ctx.font = font(600, 24, family);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(label.toUpperCase(), x + 32, y + 30);

  ctx.fillStyle = valueColor;
  fitText(ctx, value, 800, 64, family, width - 64);
  ctx.fillText(value, x + 32, y + 72);
}

/** Paints the whole card onto `canvas`, resizing it to 1080x1920. */
export function drawShareCard(canvas: HTMLCanvasElement, { data, username, scores, fontFamily }: ShareCardInput) {
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const family = fontFamily || "system-ui, sans-serif";
  const accent = getScoreColor(Math.round(data.average));
  const innerWidth = SHARE_CARD_WIDTH - PAD * 2;

  // Background: near-black with two soft glows, like the rewind itself.
  ctx.fillStyle = "#09090b";
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  glow(ctx, 120, 80, 900, "#10b981", 0.45);
  glow(ctx, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT, 1000, accent, 0.35);

  let y = 120;
  ctx.textBaseline = "top";

  // Eyebrow, with a little row of score squares as the "logo".
  [3, 5, 6, 8, 9].forEach((score, i) => {
    ctx.fillStyle = getScoreColor(score);
    ctx.beginPath();
    ctx.roundRect(PAD + i * 30, y, 22, 22, 5);
    ctx.fill();
  });
  ctx.font = font(700, 26, family);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.letterSpacing = "6px";
  ctx.fillText("TRACKMYLIFE REWIND", PAD + 170, y - 1);
  ctx.letterSpacing = "0px";
  y += 70;

  // The year, in the rewind's gradient.
  ctx.font = font(900, 280, family);
  const gradient = ctx.createLinearGradient(PAD, 0, PAD + ctx.measureText(String(data.year)).width, 0);
  gradient.addColorStop(0, "#34d399");
  gradient.addColorStop(0.35, "#38bdf8");
  gradient.addColorStop(0.7, "#a78bfa");
  gradient.addColorStop(1, "#f472b6");
  ctx.fillStyle = gradient;
  ctx.fillText(String(data.year), PAD - 10, y);
  y += 300;

  ctx.fillStyle = "#ffffff";
  fitText(ctx, `@${username}`, 700, 56, family, innerWidth);
  ctx.fillText(`@${username}`, PAD, y);
  y += 80;

  ctx.font = font(500, 36, family);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(`${data.daysLogged.toLocaleString()} days, one square at a time.`, PAD, y);
  y += 100;

  y += drawHeatmap(ctx, y, data.year, scores, family) + 80;

  // Six headline stats, two per row.
  const tileGap = 24;
  const tileWidth = (innerWidth - tileGap) / 2;
  const tileHeight = 170;
  const tiles: { label: string; value: string; color?: string }[] = [
    { label: "Days logged", value: data.daysLogged.toLocaleString() },
    { label: "Average day", value: `${data.average.toFixed(1)} / 10`, color: accent === "#0d4d3d" ? "#1abc9c" : accent },
    { label: "Longest streak", value: `${data.bestStreak} ${data.bestStreak === 1 ? "day" : "days"}` },
    { label: "Green days", value: data.greenDays.toLocaleString() },
    {
      label: "Best month",
      value: data.bestMonth
        ? new Date(data.year, data.bestMonth.monthIndex, 1).toLocaleDateString(undefined, { month: "long" })
        : "—",
    },
    { label: "Best weekday", value: data.bestWeekday ? weekdayLabel(data.bestWeekday.weekday) : "—" },
  ];
  tiles.forEach((tile, i) => {
    const x = PAD + (i % 2) * (tileWidth + tileGap);
    const tileY = y + Math.floor(i / 2) * (tileHeight + tileGap);
    drawTile(ctx, x, tileY, tileWidth, tileHeight, tile.label, tile.value, family, tile.color);
  });

  // Footer.
  ctx.textBaseline = "alphabetic";
  ctx.font = font(700, 34, family);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText(SHARE_CARD_URL, PAD, SHARE_CARD_HEIGHT - 100);
  ctx.font = font(500, 28, family);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  const tagline = "Track your year, one day at a time.";
  ctx.fillText(tagline, SHARE_CARD_WIDTH - PAD - ctx.measureText(tagline).width, SHARE_CARD_HEIGHT - 100);
}

/** The card as a PNG blob, or null if the browser can't encode it. */
export function shareCardToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
