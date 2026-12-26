/**
 * Paints the procedural demo mascot (original artwork generated in code).
 * Each part lives in its own document-sized raster; the exploded variant
 * paints every part with an offset into a single raster.
 */
import type { Doc } from "../model/types";
import { DEMO, DEMO_RASTER, DEMO_SHEET_OFFSET } from "../model/demo";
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

type PartKey = "head" | "torso" | "armL" | "armR" | "legL" | "legR";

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
}
