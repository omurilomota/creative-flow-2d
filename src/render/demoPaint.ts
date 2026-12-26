/**
 * Paints the procedural demo mascot (original artwork generated in code).
 * Each part lives in its own document-sized raster; the exploded variant
 * paints every part with an offset into a single raster.
 */
import type { Doc } from "../model/types";
import { DEMO, DEMO_RASTER, DEMO_SHEET_OFFSET, FIGHT, FIGHT_RASTER } from "../model/demo";
import { createCanvas, ctx2d, type RasterMap } from "./raster";

type C2D = CanvasRenderingContext2D;

const INK = "#1b2030";
const SKIN = "#f7c9a3";
const SKIN_DARK = "#e6ae85";
const SHIRT = "#7c8cff";
const SHIRT_DARK = "#5866dd";
const PANTS = "#303c60";
const SHOE = "#e9edf7";
const BERET = "#46d3c2";

/* --- Cores do lutador de jogo de luta (roupa azul, pele, luvas vermelhas, tênis) --- */
const OUTFIT = "#2563eb";
const OUTFIT_DARK = "#1d4ed8";
const BELT = "#dc2626";
const BELT_BUCKLE = "#fbbf24";
const GLOVE = "#ef4444";
const GLOVE_DARK = "#b91c1c";
const SHIN = "#0f172a";
const SOLE = "#f59e0b";
const HAIR = "#111827";

function ellipse(ctx: C2D, cx: number, cy: number, rx: number, ry: number, fill: string, outline = true, lw = 3.5): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function roundRectPath(ctx: C2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function roundRect(ctx: C2D, x: number, y: number, w: number, h: number, r: number, fill: string, outline = true, lw = 3.5): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function pill(ctx: C2D, a: { x: number; y: number }, b: { x: number; y: number }, width: number, fill: string): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = width + 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = width;
  ctx.strokeStyle = fill;
  ctx.stroke();
  ctx.restore();
}

function drawHead(ctx: C2D): void {
  // neck (sits behind the torso collar)
  roundRect(ctx, 310, 150, 20, 34, 9, SKIN_DARK);
  // ears
  ellipse(ctx, 275, 128, 9, 12, SKIN);
  ellipse(ctx, 365, 128, 9, 12, SKIN);
  // face
  ellipse(ctx, DEMO.head.cx, DEMO.head.cy, DEMO.head.rx, DEMO.head.ry, SKIN);
  // beret
  ctx.save();
  ctx.translate(306, 86);
  ctx.rotate(-0.22);
  ellipse(ctx, 0, 0, 37, 17, BERET);
  ctx.restore();
  ellipse(ctx, 323, 67, 5.5, 5.5, BERET);
  // eyes + brows
  ellipse(ctx, 304, 124, 6, 8, INK, false);
  ellipse(ctx, 338, 124, 6, 8, INK, false);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(296, 110);
  ctx.lineTo(311, 107);
  ctx.moveTo(331, 107);
  ctx.lineTo(346, 110);
  ctx.stroke();
  ctx.restore();
  // cheeks
  ellipse(ctx, 292, 143, 8, 5.5, "rgba(240,140,130,0.5)", false);
  ellipse(ctx, 350, 143, 8, 5.5, "rgba(240,140,130,0.5)", false);
  // smile
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(321, 136, 15, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawTorso(ctx: C2D): void {
  const { x, y, w, h } = DEMO.torso;
  roundRect(ctx, x, y, w, h, 28, SHIRT);
  // belt clipped inside the silhouette
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 28);
  ctx.clip();
  ctx.fillStyle = PANTS;
  ctx.fillRect(x, y + h - 26, w, 26);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(x + 40, y + h - 22, 8, 18);
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, 28);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  // badge
  roundRect(ctx, 304, 214, 32, 32, 10, "#2c3558");
  ctx.beginPath();
  ctx.moveTo(315, 223);
  ctx.lineTo(330, 230);
  ctx.lineTo(315, 237);
  ctx.closePath();
  ctx.fillStyle = "#ffd166";
  ctx.fill();
  // buttons
  ellipse(ctx, 320, 266, 4, 4, SHIRT_DARK);
  ellipse(ctx, 320, 282, 4, 4, SHIRT_DARK);
  // collar
  roundRect(ctx, 305, 173, 30, 15, 7, SKIN_DARK);
}

function drawArm(ctx: C2D, cfg: { origin: { x: number; y: number }; end: { x: number; y: number }; width: number }): void {
  pill(ctx, cfg.origin, cfg.end, cfg.width, SHIRT);
  const dx = cfg.end.x - cfg.origin.x;
  const dy = cfg.end.y - cfg.origin.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // cuff
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = cfg.width - 2;
  ctx.strokeStyle = SHIRT_DARK;
  ctx.beginPath();
  ctx.moveTo(cfg.end.x - ux * 22 + uy * 6, cfg.end.y - uy * 22 - ux * 6);
  ctx.lineTo(cfg.end.x - ux * 22 - uy * 6, cfg.end.y - uy * 22 + ux * 6);
  ctx.stroke();
  ctx.restore();
  // hand
  ellipse(ctx, cfg.end.x, cfg.end.y, 13, 13, SKIN);
}

function drawLeg(ctx: C2D, cfg: { origin: { x: number; y: number }; end: { x: number; y: number }; width: number }): void {
  pill(ctx, cfg.origin, cfg.end, cfg.width, PANTS);
  const dx = cfg.end.x - cfg.origin.x;
  const dy = cfg.end.y - cfg.origin.y;
  ellipse(ctx, cfg.end.x + dx * 0.06, cfg.end.y + dy * 0.02 + 5, 21, 12, SHOE);
}

/* ------------------------------------------------------------------ fight */

function drawFightHead(ctx: C2D): void {
  const { cx, cy, rx, ry, neck } = FIGHT.head;
  // neck stub (painted in the head part so it covers the torso collar)
  roundRect(ctx, neck.x - 9, neck.y, 18, 24, 9, SKIN_DARK);
  // face
  ellipse(ctx, cx, cy, rx, ry, SKIN);
  // hair + headband
  ellipse(ctx, cx, cy - ry - 4, rx + 4, 18, HAIR);
  ctx.save();
  ctx.translate(cx, cy - ry + 8);
  ctx.rotate(-0.04);
  ellipse(ctx, 0, 0, rx + 6, 13, HAIR);
  ctx.restore();
  // eyes looking right
  ellipse(ctx, cx + 6, cy - 4, 5, 7, INK, false);
  ellipse(ctx, cx + 20, cy - 4, 5, 7, INK, false);
  // brows
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(cx + 2, cy - 16);
  ctx.lineTo(cx + 11, cy - 19);
  ctx.moveTo(cx + 21, cy - 19);
  ctx.lineTo(cx + 30, cy - 16);
  ctx.stroke();
  ctx.restore();
  // mouth (determined)
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(cx + 12, cy + 10, 10, 0.28 * Math.PI, 0.72 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawFightTorso(ctx: C2D): void {
  const { x, y, w, h } = FIGHT.torso;
  roundRect(ctx, x, y, w, h, 26, OUTFIT);
  // belt
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 26);
  ctx.clip();
  ctx.fillStyle = BELT;
  ctx.fillRect(x, y + h - 20, w, 20);
  ctx.fillStyle = BELT_BUCKLE;
  ctx.fillRect(x + w / 2 - 6, y + h - 16, 12, 12);
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, 26);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  // chest stripe
  roundRect(ctx, x + 18, y + 26, 40, 56, 14, OUTFIT_DARK);
  ctx.beginPath();
  ctx.moveTo(x + 38, y + 42);
  ctx.lineTo(x + 38, y + 70);
  ctx.lineTo(x + 54, y + 56);
  ctx.closePath();
  ctx.fillStyle = BELT;
  ctx.fill();
}

function drawFightArm(ctx: C2D, cfg: { origin: { x: number; y: number }; end: { x: number; y: number }; width: number }): void {
  pill(ctx, cfg.origin, cfg.end, cfg.width, OUTFIT);
  // elbow band
  ellipse(ctx, cfg.end.x, cfg.end.y, cfg.width * 0.95, cfg.width * 0.95, OUTFIT_DARK);
}

function drawFightGlove(
  ctx: C2D,
  cfg: { origin: { x: number; y: number }; end: { x: number; y: number }; width: number },
  side: "L" | "R",
): void {
  pill(ctx, cfg.origin, cfg.end, cfg.width, GLOVE);
  const dx = cfg.end.x - cfg.origin.x;
  const dy = cfg.end.y - cfg.origin.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const hx = cfg.end.x + ux * 12;
  const hy = cfg.end.y + uy * 12;
  // mitten
  ellipse(ctx, hx, hy, 17, 15, GLOVE);
  // thumb (inwards for the right glove, outwards for the left)
  const t = side === "R" ? -1 : 1;
  ellipse(ctx, hx - uy * 7 * t, hy + ux * 7 * t, 10, 9, GLOVE);
  // knuckles
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = GLOVE_DARK;
  ctx.beginPath();
  const k1x = hx + ux * 4 - uy * 6;
  const k1y = hy + uy * 4 + ux * 6;
  ctx.moveTo(k1x, k1y);
  ctx.lineTo(k1x + ux * 8, k1y + uy * 8);
  const k2x = hx + ux * 4 + uy * 2;
  const k2y = hy + uy * 4 - ux * 2;
  ctx.moveTo(k2x, k2y);
  ctx.lineTo(k2x + ux * 7, k2y + uy * 7);
  ctx.stroke();
  ctx.restore();
}

function drawFightLeg(ctx: C2D, cfg: { origin: { x: number; y: number }; end: { x: number; y: number }; width: number }): void {
  pill(ctx, cfg.origin, cfg.end, cfg.width, OUTFIT);
}

function drawFightShoe(ctx: C2D, cfg: { origin: { x: number; y: number }; end: { x: number; y: number }; width: number }): void {
  pill(ctx, cfg.origin, cfg.end, cfg.width, SHIN);
  const dx = cfg.end.x - cfg.origin.x;
  const dy = cfg.end.y - cfg.origin.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const toeX = cfg.end.x + ux * 16;
  const toeY = cfg.end.y + uy * 10;
  // sole
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = cfg.width + 2;
  ctx.strokeStyle = SOLE;
  ctx.beginPath();
  ctx.moveTo(cfg.origin.x, cfg.origin.y);
  ctx.lineTo(toeX, toeY);
  ctx.stroke();
  ctx.restore();
  // toe cap
  ellipse(ctx, toeX, toeY, 10, 8, SOLE);
}

type PartKey = "head" | "torso" | "armL" | "armR" | "legL" | "legR";

type FightPart =
  | "head"
  | "torso"
  | "armL"
  | "armR"
  | "gloveL"
  | "gloveR"
  | "legL"
  | "legR"
  | "shoeL"
  | "shoeR";

function drawFightPart(ctx: C2D, part: FightPart): void {
  switch (part) {
    case "head":
      drawFightHead(ctx);
      break;
    case "torso":
      drawFightTorso(ctx);
      break;
    case "armL":
      drawFightArm(ctx, FIGHT.armL);
      break;
    case "armR":
      drawFightArm(ctx, FIGHT.armR);
      break;
    case "gloveL":
      drawFightGlove(ctx, FIGHT.gloveL, "L");
      break;
    case "gloveR":
      drawFightGlove(ctx, FIGHT.gloveR, "R");
      break;
    case "legL":
      drawFightLeg(ctx, FIGHT.legL);
      break;
    case "legR":
      drawFightLeg(ctx, FIGHT.legR);
      break;
    case "shoeL":
      drawFightShoe(ctx, FIGHT.shoeL);
      break;
    case "shoeR":
      drawFightShoe(ctx, FIGHT.shoeR);
      break;
  }
}

function drawPart(ctx: C2D, part: PartKey): void {
  switch (part) {
    case "head":
      drawHead(ctx);
      break;
    case "torso":
      drawTorso(ctx);
      break;
    case "armL":
      drawArm(ctx, DEMO.armL);
      break;
    case "armR":
      drawArm(ctx, DEMO.armR);
      break;
    case "legL":
      drawLeg(ctx, DEMO.legL);
      break;
    case "legR":
      drawLeg(ctx, DEMO.legR);
      break;
  }
}

const PART_RASTER: Record<PartKey, string> = {
  head: DEMO_RASTER.head,
  torso: DEMO_RASTER.torso,
  armL: DEMO_RASTER.armL,
  armR: DEMO_RASTER.armR,
  legL: DEMO_RASTER.legL,
  legR: DEMO_RASTER.legR,
};

const FIGHT_PART_RASTER: Record<FightPart, string> = {
  head: FIGHT_RASTER.head,
  torso: FIGHT_RASTER.torso,
  armL: FIGHT_RASTER.armL,
  armR: FIGHT_RASTER.armR,
  gloveL: FIGHT_RASTER.gloveL,
  gloveR: FIGHT_RASTER.gloveR,
  legL: FIGHT_RASTER.legL,
  legR: FIGHT_RASTER.legR,
  shoeL: FIGHT_RASTER.shoeL,
  shoeR: FIGHT_RASTER.shoeR,
};

export function paintDemoRasters(doc: Doc, rasters: RasterMap): void {
  const wanted = new Set<string>();
  for (const layer of doc.layers) {
    if (layer.image) wanted.add(layer.image);
    for (const id of Object.values(layer.cels)) if (id) wanted.add(id);
  }
  const scaleX = doc.width / 640;
  const scaleY = doc.height / 640;
  const make = (id: string, draw: (ctx: C2D) => void): void => {
    if (!wanted.has(id)) return;
    const canvas = createCanvas(doc.width, doc.height);
    const ctx = ctx2d(canvas);
    ctx.save();
    ctx.scale(scaleX, scaleY);
    draw(ctx);
    ctx.restore();
    rasters.set(id, canvas);
  };

  (Object.keys(PART_RASTER) as PartKey[]).forEach((part) => {
    make(PART_RASTER[part], (ctx) => drawPart(ctx, part));
  });

  make(DEMO_RASTER.sheet, (ctx) => {
    (Object.keys(PART_RASTER) as PartKey[]).forEach((part) => {
      const off = DEMO_SHEET_OFFSET[part] ?? { x: 0, y: 0 };
      ctx.save();
      ctx.translate(off.x, off.y);
      drawPart(ctx, part);
      ctx.restore();
    });
  });

  (Object.keys(FIGHT_PART_RASTER) as FightPart[]).forEach((part) => {
    make(FIGHT_PART_RASTER[part], (ctx) => drawFightPart(ctx, part));
  });
}
