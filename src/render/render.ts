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
  kind: "bone" | "select" | "circle" | "rect" | "line";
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
  t.fillStyle = "#0a0a0a";
  t.fillRect(0, 0, 16, 16);
  t.fillStyle = "#111111";
  t.fillRect(0, 0, 8, 8);
  t.fillRect(8, 8, 8, 8);
  const pat = ctx.createPattern(tile, "repeat");
  if (pat) checkerCache.set(ctx, pat);
  return pat;
}

/* ----------------------------------------------------------- frame cache */

/**
 * requestAnimationFrame com fallback síncrono para ambientes sem janela.
 */
function rAF(cb: () => void): number {
  if (typeof requestAnimationFrame === "function") return requestAnimationFrame(cb);
  setTimeout(cb, 0);
  return -1;
}

/**
 * Estado do último frame desenhado. Usado pelo cache de frame: se a entrada
 * (doc, tamanho, quadro, vista, seleção, rascunho, ossos, pivôs) e os
 * elementos canvas de cada raster não mudaram, o redesenho é pulado.
 *
 * Nota importante: a store troca o elemento canvas de um raster a cada traço
 * de pincel (cloneCanvas + rasters.set). Por isso comparar apenas layerId/
 * matrix do plano NÃO detectaria um traço novo; rastreamos a identidade do
 * canvas por rasterId.
 */
interface FrameState {
  contentSig: string;
  viewSig: string;
  overlaySig: string;
  canvasById: Map<string, HTMLCanvasElement>;
  forceFull: boolean;
  initialized: boolean;
  hadDraft: boolean;
}

const state: FrameState = {
  contentSig: "",
  viewSig: "",
  overlaySig: "",
  canvasById: new Map(),
  forceFull: true,
  initialized: false,
  hadDraft: false,
};

let rafId = -1;
let pending: { ctx: CanvasRenderingContext2D; p: SceneParams } | null = null;

function canvasRefsSnapshot(p: SceneParams): Map<string, HTMLCanvasElement> {
  const out = new Map<string, HTMLCanvasElement>();
  for (const op of [...p.plan.ops, ...p.plan.ghosts]) {
    const c = p.rasters.get(op.rasterId);
    if (c) out.set(op.rasterId, c);
  }
  return out;
}

function canvasRefsChanged(p: SceneParams): boolean {
  const cur = canvasRefsSnapshot(p);
  const prev = state.canvasById;
  if (cur.size !== prev.size) return true;
  for (const [id, c] of cur) {
    if (prev.get(id) !== c) return true;
  }
  return false;
}

function matrixSig(m: Mat): string {
  return `${m[0]},${m[1]},${m[2]},${m[3]},${m[4]},${m[5]}`;
}

function contentSignature(p: SceneParams): string {
  const { doc, plan } = p;
  const parts: string[] = [String(doc.width), String(doc.height), String(plan.frame)];
  for (const op of plan.ops) {
    parts.push(op.layerId, op.rasterId, String(op.cel), matrixSig(op.matrix));
  }
  parts.push("|");
  for (const op of plan.ghosts) {
    parts.push(op.layerId, op.rasterId, String(op.cel), matrixSig(op.matrix));
  }
  return parts.join(";");
}

function viewSignature(p: SceneParams): string {
  const { view, dpr, cssW, cssH } = p;
  return `${view.zoom}|${view.panX}|${view.panY}|${dpr}|${cssW}|${cssH}`;
}

function overlaySignature(p: SceneParams): string {
  const { selection, draft, bones, pivots } = p;
  const parts: string[] = [];
  parts.push(
    selection ? `${selection.x},${selection.y},${selection.w},${selection.h}` : "null",
  );
  parts.push(
    draft ? `${draft.kind},${draft.a.x},${draft.a.y},${draft.b.x},${draft.b.y}` : "draft:null",
  );
  for (const b of bones) {
    parts.push(b.bone.id, String(b.selected), String(b.hovered ?? false), matrixSig(b.world));
  }
  for (const pv of pivots) {
    parts.push(pv.layerId, String(pv.active), String(pv.docPoint.x), String(pv.docPoint.y));
  }
  return parts.join(";");
}

/**
 * Retorna `true` se o frame `p` exigir um redesenho em relação ao último
 * frame renderizado. Consulta pura; não muta o estado do cache.
 */
export function shouldRedraw(p: SceneParams): boolean {
  if (!state.initialized) return true;
  return (
    contentSignature(p) !== state.contentSig ||
    canvasRefsChanged(p) ||
    viewSignature(p) !== state.viewSig ||
    overlaySignature(p) !== state.overlaySig ||
    state.forceFull
  );
}

/** Força um redesenho completo no próximo frame (útil após redimensionar). */
export function markFullRedraw(): void {
  state.forceFull = true;
}

/* -------------------------------------------------------------- scene */

/**
 * Desenha a cena completa (fundo, grade, conteúdo e overlays). Equivalente ao
 * comportamento original de `drawScene`, separado para ser reutilizado tanto
 * pelo redesenho completo quanto pelo cache de frame.
 */
function drawSceneFull(ctx: CanvasRenderingContext2D, p: SceneParams): void {
  const { doc, view, dpr, cssW, cssH } = p;
  const zoom = view.zoom;
  const rx = view.panX;
  const ry = view.panY;
  const rw = doc.width * zoom;
  const rh = doc.height * zoom;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, cssW, cssH);

  // Artboard: placa escura plana, sem sombra difusa
  ctx.save();
  ctx.fillStyle = "#0f0f0f";
  ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();
  const pat = checkerPattern(ctx);
  ctx.fillStyle = pat ?? "#0a0a0a";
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

  drawOverlays(ctx, p);
}

/** Desenha apenas as camadas de sobreposição (frame, crosshair, seleção, pivôs, ossos, rascunho). */
function drawOverlays(ctx: CanvasRenderingContext2D, p: SceneParams): void {
  const { doc, view, dpr, cssW, cssH } = p;
  const zoom = view.zoom;
  const rx = view.panX;
  const ry = view.panY;
  const rw = doc.width * zoom;
  const rh = doc.height * zoom;
  const S = (pt: Vec2): Vec2 => ({ x: rx + pt.x * zoom, y: ry + pt.y * zoom });

  // Artboard frame
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#444444";
  ctx.strokeRect(rx + 1, ry + 1, Math.max(0, rw - 2), Math.max(0, rh - 2));

  // Focus crosshair on the artboard edges
  ctx.strokeStyle = "#333333";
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
    ctx.fillStyle = "rgba(234,179,8,0.20)";
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#eab308";
    ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x - 1, b.y - a.y - 1);
    ctx.restore();
  }

  // Pivots
  for (const pv of p.pivots) {
    const c = S(pv.docPoint);
    const r = pv.active ? 5 : 4;
    const color = pv.active ? "#eab308" : "#f97316";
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
    ctx.arc(c.x, c.y, 1.2, 0, TAU);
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
    ctx.fillStyle = sb.selected ? "#eab308" : sb.hovered ? "rgba(249,115,22,0.45)" : "rgba(249,115,22,0.30)";
    ctx.fill();
    ctx.lineWidth = sb.selected ? 2 : 1.4;
    ctx.strokeStyle = sb.selected ? "#eab308" : "#f97316";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(o.x, o.y, sb.selected ? 3 : 2.5, 0, TAU);
    ctx.fillStyle = sb.selected ? "#ffffff" : "#eab308";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#050505";
    ctx.stroke();

    if (sb.selected) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4, 0, TAU);
      ctx.fillStyle = "#eab308";
      ctx.fill();
      ctx.strokeStyle = "#050505";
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
      ctx.fillStyle = "rgba(234,179,8,0.20)";
      ctx.strokeStyle = "#eab308";
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    } else if (p.draft.kind === "bone") {
      ctx.strokeStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(a.x, a.y, 4, 0, TAU);
      ctx.fillStyle = "#f97316";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.5, 0, TAU);
      ctx.fill();
    } else {
      // Pré-visualização de círculo/elipse, retângulo ou linha (arrasto de 2 pontos).
      ctx.strokeStyle = "#f97316";
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      ctx.beginPath();
      if (p.draft.kind === "line") {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      } else if (p.draft.kind === "rect") {
        ctx.rect(x, y, w, h);
      } else {
        // circle: elipse inscrita na caixa delimitadora do arrasto.
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.ellipse(cx, cy, Math.max(w / 2, 0.5), Math.max(h / 2, 0.5), 0, 0, TAU);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Desenha apenas os overlays sobre o frame já presente no canvas. Usado quando
 * o conteúdo (rasters/plano/vista) não mudou, apenas elementos de UI como
 * seleção, rascunho, ossos ou pivôs. Evita o custo do clearRect + redesenho
 * de todo o conteúdo (especialmente relevante em documentos 2048×2048).
 */
function drawOverlaysOnly(ctx: CanvasRenderingContext2D, p: SceneParams): void {
  ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
  drawOverlays(ctx, p);
}

/**
 * Ponto de entrada da cena. Mesma assinatura do `drawScene` original, mas com:
 * 1. Cache de frame: se nada mudou, não desenha nada.
 * 2. Overlay-only: se só a seleção/rascunho/ossos/pivôs mudaram, redesenha
 *    apenas isso (dirty rectangle leve sobre o conteúdo já pintado).
 * 3. Throttle por requestAnimationFrame: no máximo ~60 fps, mesmo que touch()
 *    seja chamado mais rápido (arrasto rápido do mouse).
 */
export function drawScene(ctx: CanvasRenderingContext2D, p: SceneParams): void {
  // Primeiro frame desenha síncrono para não deixar a tela em branco no load.
  if (!state.initialized) {
    state.initialized = true;
    drawSceneFull(ctx, p);
    state.contentSig = contentSignature(p);
    state.viewSig = viewSignature(p);
    state.overlaySig = overlaySignature(p);
    state.canvasById = canvasRefsSnapshot(p);
    state.forceFull = false;
    return;
  }

  // Coalescência via requestAnimationFrame: guarda os parâmetros mais recentes
  // e dispara um único frame. Chamadas repetidas entre frames são ignoradas.
  pending = { ctx, p };
  if (rafId !== -1) return;
  rafId = rAF(() => {
    rafId = -1;
    const cur = pending;
    pending = null;
    if (!cur) return;
    drawSceneNow(cur.ctx, cur.p);
  });
}

function drawSceneNow(ctx: CanvasRenderingContext2D, p: SceneParams): void {
  const contentSig = contentSignature(p);
  const viewSig = viewSignature(p);
  const overlaySig = overlaySignature(p);
  const rastersChanged = canvasRefsChanged(p);

  const force = state.forceFull;
  state.forceFull = false;

  const contentChanged = contentSig !== state.contentSig || rastersChanged;
  const viewChanged = viewSig !== state.viewSig;

  const nothingChanged =
    !contentChanged && !viewChanged && overlaySig === state.overlaySig && !force;

  if (nothingChanged) {
    // Nada mudou: mantém o frame atual na tela.
    return;
  }

  if (contentChanged || viewChanged) {
    // Redesenho completo (clearRect + fundo + conteúdo + overlays).
    drawSceneFull(ctx, p);
  } else if (p.draft || state.hadDraft) {
    // Um rascunho de arrasto (círculo/retângulo/linha/seleção/osso) se move
    // a cada evento do mouse, ou acabou de terminar (rascunho anterior ainda
    // pintado no canvas). Redesenha tudo para apagar o preview anterior e
    // não deixar rastro de linhas durante/depois do arrasto.
    drawSceneFull(ctx, p);
  } else {
    // Só os overlays mudaram: redesenha apenas eles sobre o conteúdo existente.
    drawOverlaysOnly(ctx, p);
  }

  state.contentSig = contentSig;
  state.viewSig = viewSig;
  state.overlaySig = overlaySig;
  state.canvasById = canvasRefsSnapshot(p);
  state.hadDraft = !!p.draft;
}
