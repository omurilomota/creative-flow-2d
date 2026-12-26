/**
 * Canvas rendering: render-plan compositor, frame/sheet export and the
 * interactive scene (artboard, transparent grid, onion skin, overlays).
 */
import type { Bone, Doc, Rect, Vec2 } from "../model/types";
import { apply, mul, type Mat } from "../model/transform";
import type { EditMode, RenderOp, RenderPlan } from "../model/renderPlan";
import { buildRenderPlan } from "../model/renderPlan";
import { computeSheetLayout, type SheetLayout } from "../model/exportPlan";
import { createCanvas, ctx2d, type RasterMap } from "./raster";

const TAU = Math.PI * 2;

/** Draw render ops, composing each op matrix with the context's current transform. */
export function drawOps(ctx: CanvasRenderingContext2D, ops: RenderOp[], rasters: RasterMap): void {
  const base = ctx.getTransform();
  const bm: Mat = [base.a, base.b, base.c, base.d, base.e, base.f];
  for (const op of ops) {
    const raster = rasters.get(op.rasterId);
    if (!raster) continue;
    const m = mul(bm, op.matrix);
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    ctx.drawImage(raster, 0, 0);
  }
  ctx.setTransform(base);
}

/* ------------------------------------------------------------- export */

export interface FrameRenderOptions {
  scale?: number;
  mode?: EditMode;
}

/** Composite a single frame on a transparent background. */
export function renderFrameToCanvas(
  doc: Doc,
  rasters: RasterMap,
  frame: number,
  opts: FrameRenderOptions = {},
): HTMLCanvasElement {
  const scale = opts.scale ?? 1;
  const fw = Math.max(1, Math.round(doc.width * scale));
  const fh = Math.max(1, Math.round(doc.height * scale));
  const canvas = createCanvas(fw, fh);
  const ctx = ctx2d(canvas);
  ctx.imageSmoothingEnabled = scale < 1;
  const plan = buildRenderPlan(doc, frame, { mode: opts.mode ?? "anim" });
  ctx.setTransform(fw / doc.width, 0, 0, fh / doc.height, 0, 0);
  drawOps(ctx, plan.ops, rasters);
  return canvas;
}

export interface SheetRenderOptions {
  columns: number;
  padding: number;
  scale: number;
  frameCount?: number;
}

export interface SheetRenderResult {
  canvas: HTMLCanvasElement;
  layout: SheetLayout;
}

/** Composite the whole animation into a spritesheet (transparent background). */
export function renderSheetToCanvas(
  doc: Doc,
  rasters: RasterMap,
  opts: SheetRenderOptions,
): SheetRenderResult {
  const scale = opts.scale;
  const fw = Math.max(1, Math.round(doc.width * scale));
  const fh = Math.max(1, Math.round(doc.height * scale));
  const frameCount = Math.min(
    doc.anim.duration,
    Math.max(1, Math.floor(opts.frameCount ?? doc.anim.duration)),
  );
  const layout = computeSheetLayout({
    frameCount,
    frameW: fw,
    frameH: fh,
    columns: opts.columns,
    padding: opts.padding,
  });
  const canvas = createCanvas(layout.sheetW, layout.sheetH);
  const ctx = ctx2d(canvas);
  ctx.imageSmoothingEnabled = scale < 1;
  for (const pl of layout.placements) {
    const plan = buildRenderPlan(doc, pl.frame, { mode: "anim" });
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(pl.x, pl.y, pl.w, pl.h);
    ctx.clip();
    ctx.setTransform(pl.w / doc.width, 0, 0, pl.h / doc.height, pl.x, pl.y);
    drawOps(ctx, plan.ops, rasters);
    ctx.restore();
  }
  return { canvas, layout };
}

/* -------------------------------------------------------------- scene */

export interface SceneBoneView {
  bone: Bone;
  world: Mat;
  selected: boolean;
  hovered?: boolean;
}

export interface ScenePivotView {
  layerId: string;
  docPoint: Vec2;
  active: boolean;
}

export interface SceneDraft {
  kind: "bone" | "select";
  a: Vec2;
  b: Vec2;
}

export interface SceneParams {
  doc: Doc;
  rasters: RasterMap;
  plan: RenderPlan;
  view: { zoom: number; panX: number; panY: number };
  dpr: number;
  cssW: number;
  cssH: number;
  bones: SceneBoneView[];
  pivots: ScenePivotView[];
  selection: Rect | null;
  draft: SceneDraft | null;
}

const checkerCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();

function checkerPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const cached = checkerCache.get(ctx);
  if (cached) return cached;
  const tile = createCanvas(16, 16);
  const t = ctx2d(tile);
  t.fillStyle = "#1b2029";
  t.fillRect(0, 0, 16, 16);
  t.fillStyle = "#252c38";
  t.fillRect(0, 0, 8, 8);
  t.fillRect(8, 8, 8, 8);
  const pat = ctx.createPattern(tile, "repeat");
  if (pat) checkerCache.set(ctx, pat);
  return pat;
}

export function drawScene(ctx: CanvasRenderingContext2D, p: SceneParams): void {
  const { doc, view, dpr, cssW, cssH } = p;
  const zoom = view.zoom;
  const rx = view.panX;
  const ry = view.panY;
  const rw = doc.width * zoom;
  const rh = doc.height * zoom;
  const S = (pt: Vec2): Vec2 => ({ x: rx + pt.x * zoom, y: ry + pt.y * zoom });

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = "#0a0c11";
  ctx.fillRect(0, 0, cssW, cssH);

  // Artboard: soft shadow + transparent checkerboard
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#161a23";
  ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();
  const pat = checkerPattern(ctx);
  ctx.fillStyle = pat ?? "#1b2029";
  ctx.fillRect(rx, ry, rw, rh);

  // Scene content in document space
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * view.panX, dpr * view.panY);
  ctx.imageSmoothingEnabled = zoom < 1;
  if (p.plan.ghosts.length > 0) {
    ctx.save();
    ctx.globalAlpha = 0.3;
    drawOps(ctx, p.plan.ghosts, p.rasters);
    ctx.restore();
  }
  drawOps(ctx, p.plan.ops, p.rasters);
  ctx.restore();

  // Artboard frame
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));

  // Focus crosshair on the artboard edges
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.beginPath();
  ctx.moveTo(0, ry + rh / 2);
  ctx.lineTo(rx, ry + rh / 2);
  ctx.moveTo(rx + rw, ry + rh / 2);
  ctx.lineTo(cssW, ry + rh / 2);
  ctx.moveTo(rx + rw / 2, 0);
  ctx.lineTo(rx + rw / 2, ry);
  ctx.moveTo(rx + rw / 2, ry + rh);
  ctx.lineTo(rx + rw / 2, cssH);
  ctx.stroke();

  // Selection (state)
  if (p.selection) {
    const a = S({ x: p.selection.x, y: p.selection.y });
    const b = S({ x: p.selection.x + p.selection.w, y: p.selection.y + p.selection.h });
    ctx.save();
    ctx.fillStyle = "rgba(124,140,255,0.10)";
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#aab4ff";
    ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x - 1, b.y - a.y - 1);
    ctx.restore();
  }

  // Pivots
  for (const pv of p.pivots) {
    const c = S(pv.docPoint);
    const r = pv.active ? 7 : 5.5;
    const color = pv.active ? "#ffd08a" : "#f2b45f";
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = pv.active ? 2 : 1.6;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c.x - r - 3, c.y);
    ctx.lineTo(c.x + r + 3, c.y);
    ctx.moveTo(c.x, c.y - r - 3);
    ctx.lineTo(c.x, c.y + r + 3);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Bones (unselected first, selected last)
  const ordered = [...p.bones].sort((a, b) => Number(a.selected) - Number(b.selected));
  for (const sb of ordered) {
    const o = S(apply(sb.world, { x: 0, y: 0 }));
    const t = S(apply(sb.world, { x: sb.bone.length, y: 0 }));
    const dx = t.x - o.x;
    const dy = t.y - o.y;
    const len = Math.hypot(dx, dy);
    if (len < 3) continue;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const hw = Math.max(4, Math.min(9, len * 0.16));
    const k = Math.min(len * 0.3, 26);
    const sx = o.x + ux * k;
    const sy = o.y + uy * k;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(sx + nx * hw, sy + ny * hw);
    ctx.lineTo(t.x, t.y);
    ctx.lineTo(sx - nx * hw, sy - ny * hw);
    ctx.closePath();
    ctx.fillStyle = sb.selected
      ? "rgba(124,140,255,0.42)"
      : sb.hovered
        ? "rgba(70,211,194,0.32)"
        : "rgba(70,211,194,0.20)";
    ctx.fill();
    ctx.lineWidth = sb.selected ? 2 : 1.4;
    ctx.strokeStyle = sb.selected ? "#bcc6ff" : "rgba(70,211,194,0.95)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(o.x, o.y, sb.selected ? 4.5 : 3.5, 0, TAU);
    ctx.fillStyle = sb.selected ? "#eef1f8" : "#46d3c2";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(8,10,14,0.85)";
    ctx.stroke();

    if (sb.selected) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4, 0, TAU);
      ctx.fillStyle = "#bcc6ff";
      ctx.fill();
      ctx.strokeStyle = "rgba(8,10,14,0.85)";
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draft gesture
  if (p.draft) {
    const a = S(p.draft.a);
    const b = S(p.draft.b);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    if (p.draft.kind === "select") {
      ctx.fillStyle = "rgba(124,140,255,0.10)";
      ctx.strokeStyle = "#aab4ff";
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    } else {
      ctx.strokeStyle = "#46d3c2";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(a.x, a.y, 4, 0, TAU);
      ctx.fillStyle = "rgba(70,211,194,0.9)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
