/**
 * Pointer gestures on the canvas: drawing strokes, rectangular selection,
 * bone creation/rotation/translation and pivot dragging.
 * All coordinates are document pixels (already converted from screen space).
 */
import type { Doc, Layer, Pose, Vec2 } from "../model/types";
import { ZERO_POSE } from "../model/types";
import * as D from "../model/document";
import {
  IDENTITY,
  angleOf,
  apply,
  distance,
  docToLocal,
  invert,
  localAngle,
  poseMapAt,
  worldMatrices,
  type Mat,
} from "../model/transform";
import { buildLayerMatrices, type EditMode } from "../model/renderPlan";
import { cloneCanvas, createCanvas, ctx2d } from "../render/raster";
import type { SceneDraft } from "../render/render";
import { markFullRedraw } from "../render/render";
import { getState, moveLayer, pushHistory, rotateLayer, scheduleAutoSave, setColor, setTool, toast, touch } from "./store";

interface StrokeGesture {
  kind: "stroke";
  ctx: CanvasRenderingContext2D;
  inv: Mat;
  mode: "brush" | "pencil" | "eraser";
  color: string;
  size: number;
  prevDoc: Vec2;
  prevMid: Vec2;
  pixel: { x: number; y: number } | null;
  moved: boolean;
}

interface SelectGesture {
  kind: "select";
  anchor: Vec2;
  current: Vec2;
}

interface BoneCreateGesture {
  kind: "bone-create";
  start: Vec2;
  current: Vec2;
  parentId: string | null;
}

interface BoneDragGesture {
  kind: "bone-drag";
  boneId: string;
  part: "body" | "origin" | "tip";
  mode: EditMode;
  frame: number;
  activated: boolean;
  p0: Vec2;
  angularOffset: number;
  originOffset: Vec2;
}

interface PivotGesture {
  kind: "pivot-drag";
  layerId: string;
  p0: Vec2;
  offset: Vec2;
  activated: boolean;
}

interface ShapeGesture {
  kind: "shape";
  tool: "circle" | "rect" | "line";
  start: Vec2;
  current: Vec2;
}

interface LayerMoveGesture {
  kind: "moveLayer";
  layerId: string;
  start: Vec2;
  current: Vec2;
  /** Deslocamento alvo (current - start) em pixels do documento, enquanto o arrasto está ativo. */
  previewOffset: Vec2;
}

interface LayerRotateGesture {
  kind: "rotateLayer";
  layerId: string;
  start: Vec2;
  current: Vec2;
  center: Vec2;
  startAngle: number;
  currentAngle: number;
  /** Ângulo delta (currentAngle - startAngle) em radianos, enquanto o arrasto está ativo. */
  previewRotation: number;
}

type Gesture =
  | StrokeGesture
  | SelectGesture
  | BoneCreateGesture
  | BoneDragGesture
  | PivotGesture
  | ShapeGesture
  | LayerMoveGesture
  | LayerRotateGesture;

let g: Gesture | null = null;

export function isGestureActive(): boolean {
  return g !== null;
}

export function getDraft(): SceneDraft | null {
  if (!g) return null;
  if (g.kind === "select") return { kind: "select", a: g.anchor, b: g.current };
  if (g.kind === "bone-create") return { kind: "bone", a: g.start, b: g.current };
  if (g.kind === "shape") return { kind: g.tool, a: g.start, b: g.current };
  return null;
}

/** Pré-visualização do arrasto de mover camada, se houver um ativo. */
export function getLayerMovePreview(): { layerId: string; offset: Vec2 } | null {
  return g?.kind === "moveLayer" ? { layerId: g.layerId, offset: g.previewOffset } : null;
}

/** Pré-visualização do arrasto de rotacionar camada, se houver um ativo. */
export function getLayerRotatePreview(): {
  layerId: string;
  center: Vec2;
  current: Vec2;
  startAngle: number;
  currentAngle: number;
  rotation: number;
} | null {
  if (g?.kind !== "rotateLayer") return null;
  return {
    layerId: g.layerId,
    center: g.center,
    current: g.current,
    startAngle: g.startAngle,
    currentAngle: g.currentAngle,
    rotation: g.previewRotation,
  };
}

/**
 * Pré-visualização numérica do gesto de mover/rotacionar camada em andamento.
 * Devolve null quando não há gesto ativo ou quando o gesto não é de camada.
 *
 * - moveLayer: dx/dy são o deslocamento em px do documento desde o início do arrasto.
 * - rotateLayer: deg é o desvio angular em graus desde o início do arrasto
 *   (positivo = anti-horário, normalizado para [-180, 180]).
 */
export interface GesturePreview {
  kind: "move" | "rotate";
  layerId: string;
  /** Deslocamento em X desde o início do gesto (document pixels). */
  dx: number;
  /** Deslocamento em Y desde o início do gesto (document pixels). */
  dy: number;
  /** Desvio angular desde o início do gesto, em graus. */
  deg: number;
}

export function getGesturePreview(): GesturePreview | null {
  if (!g) return null;
  if (g.kind === "moveLayer") {
    return {
      kind: "move",
      layerId: g.layerId,
      dx: g.current.x - g.start.x,
      dy: g.current.y - g.start.y,
      deg: 0,
    };
  }
  if (g.kind === "rotateLayer") {
    let delta = g.currentAngle - g.startAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    return {
      kind: "rotate",
      layerId: g.layerId,
      dx: 0,
      dy: 0,
      deg: (delta * 180) / Math.PI,
    };
  }
  return null;
}

/* ---------------------------------------------------------------- entry */

export function beginToolGesture(p: Vec2): void {
  // Não inicia um novo gesto enquanto outro já estiver ativo. Isso evita
  // gestos duplicados (ex.: pointerdown duplo sem pointerup entre eles), que
  // fariam pushHistory ser chamado mais de uma vez por um único arrasto de osso.
  if (g !== null) return;
  const st = getState();
  switch (st.tool) {
    case "brush":
    case "pencil":
    case "eraser":
      beginStroke(p);
      break;
    case "select":
      beginSelect(p);
      break;
    case "bone":
      beginBone(p);
      break;
    case "pivot":
      beginPivot(p);
      break;
    case "circle":
    case "rect":
    case "line":
      beginShape(st.tool, p);
      break;
    case "floodFill":
      floodFillAt(p);
      break;
    case "colorPicker":
      colorPickAt(p);
      break;
    case "magicWand":
      magicWandAt(p);
      break;
    case "moveLayer":
      beginMoveLayer(p);
      break;
    case "rotateLayer":
      beginRotateLayer(p);
      break;
    default:
      g = null;
  }
}

export function moveToolGesture(p: Vec2): void {
  if (!g) return;
  switch (g.kind) {
    case "stroke":
      strokePoint(g, p);
      touch();
      break;
    case "select":
      g.current = p;
      touch();
      break;
    case "bone-create":
      g.current = p;
      touch();
      break;
    case "bone-drag":
      moveBoneDrag(g, p);
      break;
    case "pivot-drag":
      movePivotDrag(g, p);
      break;
    case "shape":
      g.current = p;
      touch();
      break;
    case "moveLayer": {
      const mg = g as LayerMoveGesture;
      mg.current = p;
      mg.previewOffset = { x: p.x - mg.start.x, y: p.y - mg.start.y };
      touch();
      break;
    }
    case "rotateLayer": {
      const rg = g as LayerRotateGesture;
      rg.current = p;
      rg.currentAngle = Math.atan2(p.y - rg.center.y, p.x - rg.center.x);
      let rot = rg.currentAngle - rg.startAngle;
      while (rot > Math.PI) rot -= Math.PI * 2;
      while (rot < -Math.PI) rot += Math.PI * 2;
      rg.previewRotation = rot;
      touch();
      break;
    }
  }
}

export function endToolGesture(): void {
  if (!g) return;
  const wasLayerGesture = g.kind === "moveLayer" || g.kind === "rotateLayer";
  if (g.kind === "select") finishSelect(g);
  else if (g.kind === "bone-create") finishBoneCreate(g);
  else if (g.kind === "shape") finishShape(g);
  else if (g.kind === "moveLayer") finishMoveLayer(g);
  else if (g.kind === "rotateLayer") finishRotateLayer(g);
  g = null;
  touch();
  scheduleAutoSave();
  // Garante que o fantasma de pré-visualização seja apagado do canvas ao
  // encerrar o arrasto de camada (o desenho definitivo já foi aplicado ou
  // o arrasto foi muito pequeno e não mutou o documento).
  if (wasLayerGesture) markFullRedraw();
}

export function cancelToolGesture(): void {
  if (!g) return;
  const wasLayerGesture = g.kind === "moveLayer" || g.kind === "rotateLayer";
  g = null;
  touch();
  scheduleAutoSave();
  if (wasLayerGesture) markFullRedraw();
}

/* -------------------------------------------------------------- strokes */

function linePixels(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let x0 = a.x;
  let y0 = a.y;
  const dx = Math.abs(b.x - x0);
  const dy = Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1;
  const sy = y0 < b.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 8192; guard++) {
    out.push({ x: x0, y: y0 });
    if (x0 === b.x && y0 === b.y) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return out;
}

function strokePoint(sg: StrokeGesture, p: Vec2, first = false): void {
  const ctx = sg.ctx;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (sg.mode === "pencil") {
    const a = apply(sg.inv, p);
    const pt = { x: Math.floor(a.x), y: Math.floor(a.y) };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = sg.color;
    const pts = sg.pixel ? linePixels(sg.pixel, pt) : [pt];
    for (const q of pts) ctx.fillRect(q.x, q.y, sg.size, sg.size);
    sg.pixel = pt;
  } else {
    ctx.setTransform(sg.inv[0], sg.inv[1], sg.inv[2], sg.inv[3], sg.inv[4], sg.inv[5]);
    ctx.globalCompositeOperation = sg.mode === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = sg.mode === "eraser" ? "#000000" : sg.color;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = sg.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (first) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, sg.size / 2, 0, Math.PI * 2);
      ctx.fill();
      sg.prevDoc = p;
      sg.prevMid = p;
    } else {
      const mid = { x: (sg.prevDoc.x + p.x) / 2, y: (sg.prevDoc.y + p.y) / 2 };
      ctx.beginPath();
      ctx.moveTo(sg.prevMid.x, sg.prevMid.y);
      ctx.quadraticCurveTo(sg.prevDoc.x, sg.prevDoc.y, mid.x, mid.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      sg.prevMid = mid;
      sg.prevDoc = p;
      sg.moved = true;
    }
  }
  ctx.restore();
}

function beginStroke(p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para desenhar.", "warn");
    return;
  }
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada. Desbloqueie no painel Camadas.`, "warn");
    return;
  }
  if (!layer.visible) {
    toast(`A camada “${layer.name}” está oculta. Torne-a visível para desenhar.`, "warn");
    return;
  }
  const matrix = buildLayerMatrices(doc, st.frame, st.mode).get(layer.id) ?? IDENTITY;
  const inv = invert(matrix) ?? IDENTITY;
  const tool: StrokeGesture["mode"] = st.tool === "pencil" ? "pencil" : st.tool === "eraser" ? "eraser" : "brush";
  const size = tool === "pencil" ? st.pencilSize : tool === "eraser" ? st.eraserSize : st.brushSize;

  // Snapshot first: everything below mutates the document or replaces a raster.
  pushHistory();

  let canvas: HTMLCanvasElement;
  if (D.celModeOf(layer)) {
    const exactId = layer.cels[String(st.frame)];
    const existing = exactId ? st.rasters.get(exactId) : undefined;
    if (exactId && existing) {
      canvas = cloneCanvas(existing);
      st.rasters.set(exactId, canvas);
    } else {
      const held = D.activeRasterOf(layer, st.frame).rasterId;
      const baseId = held ?? layer.image;
      const base = baseId ? st.rasters.get(baseId) : undefined;
      canvas = createCanvas(doc.width, doc.height);
      if (base) ctx2d(canvas).drawImage(base, 0, 0);
      const id = D.uid("cel");
      st.rasters.set(id, canvas);
      layer.cels[String(st.frame)] = id;
      toast(`Novo cel no quadro ${st.frame} (cópia do desenho anterior).`);
    }
  } else if (layer.image) {
    const existing = st.rasters.get(layer.image);
    if (existing) {
      canvas = cloneCanvas(existing);
      st.rasters.set(layer.image, canvas);
    } else {
      canvas = createCanvas(doc.width, doc.height);
      st.rasters.set(layer.image, canvas);
    }
  } else {
    canvas = createCanvas(doc.width, doc.height);
    const id = D.uid("img");
    st.rasters.set(id, canvas);
    layer.image = id;
  }

  g = {
    kind: "stroke",
    ctx: ctx2d(canvas),
    inv,
    mode: tool,
    color: st.color,
    size,
    prevDoc: p,
    prevMid: p,
    pixel: null,
    moved: false,
  };
  strokePoint(g, p, true);
  touch();
}

/* ------------------------------------------------------------ formas (círculo, retângulo, linha) */

function beginShape(tool: "circle" | "rect" | "line", p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para desenhar.", "warn");
    return;
  }
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  if (!layer.visible) {
    toast(`A camada “${layer.name}” está oculta. Torne-a visível para desenhar.`, "warn");
    return;
  }
  const c = clampToDoc(p);
  g = { kind: "shape", tool, start: c, current: c };
  touch();
}

/** Garante um canvas exclusivo (copy-on-write) para o raster ativo da camada no quadro. */
function activeCanvasForLayer(layer: Layer, frame: number): HTMLCanvasElement {
  const st = getState();
  const doc = st.doc;
  let canvas: HTMLCanvasElement;
  if (D.celModeOf(layer)) {
    const exactId = layer.cels[String(frame)];
    const existing = exactId ? st.rasters.get(exactId) : undefined;
    if (exactId && existing) {
      canvas = cloneCanvas(existing);
      st.rasters.set(exactId, canvas);
    } else {
      const held = D.activeRasterOf(layer, frame).rasterId;
      const baseId = held ?? layer.image;
      const base = baseId ? st.rasters.get(baseId) : undefined;
      canvas = createCanvas(doc.width, doc.height);
      if (base) ctx2d(canvas).drawImage(base, 0, 0);
      const id = D.uid("cel");
      st.rasters.set(id, canvas);
      layer.cels[String(frame)] = id;
      toast(`Novo cel no quadro ${frame} (cópia do desenho anterior).`);
    }
  } else if (layer.image) {
    const existing = st.rasters.get(layer.image);
    if (existing) {
      canvas = cloneCanvas(existing);
      st.rasters.set(layer.image, canvas);
    } else {
      canvas = createCanvas(doc.width, doc.height);
      st.rasters.set(layer.image, canvas);
    }
  } else {
    canvas = createCanvas(doc.width, doc.height);
    const id = D.uid("img");
    st.rasters.set(id, canvas);
    layer.image = id;
  }
  return canvas;
}

function finishShape(sg: ShapeGesture): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer || layer.locked || !layer.visible) return;
  const a = clampToDoc(sg.start);
  const b = clampToDoc(sg.current);
  if (a.x === b.x && a.y === b.y) return;
  // Snapshot first: everything below mutates a raster.
  pushHistory();
  // Desenha no espaço local da camada (inverso da matriz de osso/transformação).
  const matrix = buildLayerMatrices(doc, st.frame, st.mode).get(layer.id) ?? IDENTITY;
  const inv = invert(matrix) ?? IDENTITY;
  const p1 = apply(inv, a);
  const p2 = apply(inv, b);
  const canvas = activeCanvasForLayer(layer, st.frame);
  const ctx = ctx2d(canvas);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = st.color;
  ctx.lineWidth = st.brushSize;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (sg.tool === "line") {
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
  } else if (sg.tool === "rect") {
    ctx.rect(p1.x, p1.y, Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
  } else {
    // circle / ellipse: o arrasto define a caixa delimitadora da elipse.
    const cx = (p1.x + p2.x) / 2;
    const cy = (p1.y + p2.y) / 2;
    const rx = Math.abs(p2.x - p1.x) / 2;
    const ry = Math.abs(p2.y - p1.y) / 2;
    ctx.ellipse(cx, cy, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
  // Não chama touch() aqui: a publicação é feita por endToolGesture após
  // definir g = null, evitando um frame intermediário em que o desenho
  // definitivo e o preview do rascunho ficariam sobrepostos (fantasma/rastro
  // logo após soltar). Mantém consistência com finishSelect e finishBoneCreate.
}

/* ------------------------------------------------------------ mover / girar camada */

function beginMoveLayer(p: Vec2): void {
  const st = getState();
  const layer = D.findLayer(st.doc, st.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para mover.", "warn");
    g = null;
    touch();
    return;
  }
  const active = D.activeRasterOf(layer, st.frame);
  if (!active.rasterId || !st.rasters.get(active.rasterId)) {
    toast("A camada selecionada não tem desenho neste quadro.", "warn");
    g = null;
    touch();
    return;
  }
  g = { kind: "moveLayer", layerId: layer.id, start: p, current: p, previewOffset: { x: 0, y: 0 } };
  touch();
}

function beginRotateLayer(p: Vec2): void {
  const st = getState();
  const layer = D.findLayer(st.doc, st.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para rotacionar.", "warn");
    g = null;
    touch();
    return;
  }
  const active = D.activeRasterOf(layer, st.frame);
  if (!active.rasterId || !st.rasters.get(active.rasterId)) {
    toast("A camada selecionada não tem desenho neste quadro.", "warn");
    g = null;
    touch();
    return;
  }
  const matrix = buildLayerMatrices(st.doc, st.frame, st.mode).get(layer.id) ?? IDENTITY;
  const center = layer.pivot ? apply(matrix, layer.pivot) : { x: st.doc.width / 2, y: st.doc.height / 2 };
  const startAngle = Math.atan2(p.y - center.y, p.x - center.x);
  g = {
    kind: "rotateLayer",
    layerId: layer.id,
    start: p,
    current: p,
    center,
    startAngle,
    currentAngle: startAngle,
    previewRotation: 0,
  };
  touch();
}

function finishMoveLayer(mg: LayerMoveGesture): void {
  const dx = mg.current.x - mg.start.x;
  const dy = mg.current.y - mg.start.y;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
  moveLayer(mg.layerId, dx, dy);
}

function finishRotateLayer(rg: LayerRotateGesture): void {
  let delta = rg.currentAngle - rg.startAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const deg = (delta * 180) / Math.PI;
  if (Math.abs(deg) < 0.5) return;
  rotateLayer(rg.layerId, deg);
}

/* ------------------------------------------------------------ selection */

function clampToDoc(p: Vec2): Vec2 {
  const doc = getState().doc;
  return { x: Math.max(0, Math.min(doc.width, p.x)), y: Math.max(0, Math.min(doc.height, p.y)) };
}

function beginSelect(p: Vec2): void {
  const st = getState();
  // Iniciar uma nova seleção descarta qualquer seleção anterior, evitando
  // que várias seleções fiquem ativas ao mesmo tempo.
  st.selection = null;
  if (st.mode !== "rest") {
    toast("A seleção retangular é feita no modo Repouso. Volte ao repouso e tente de novo.", "warn");
    return;
  }
  if (!D.findLayer(st.doc, st.activeLayerId)) {
    toast("Selecione uma camada para recortar.", "warn");
    return;
  }
  const c = clampToDoc(p);
  g = { kind: "select", anchor: c, current: c };
  touch();
}

function finishSelect(sg: SelectGesture): void {
  const st = getState();
  const a = sg.anchor;
  const b = clampToDoc(sg.current);
  const rect = D.clampRect(
    { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) },
    st.doc,
  );
  const bigEnough = rect !== null && rect.w * st.view.zoom >= 3 && rect.h * st.view.zoom >= 3;
  st.selection = bigEnough ? rect : null;
}

/* ---------------------------------------------------------------- bones */

interface BoneHit {
  boneId: string;
  part: "origin" | "tip" | "body";
}

function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-9) return distance(p, a);
  let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

function hitTestBone(doc: Doc, frame: number, mode: EditMode, p: Vec2, tol: number): BoneHit | null {
  const poses = mode === "anim" ? poseMapAt(doc, frame) : null;
  const worlds = worldMatrices(doc.bones, poses ? (id) => poses.get(id) : undefined);
  let handle: { boneId: string; part: "origin" | "tip"; d: number } | null = null;
  let body: { boneId: string; d: number } | null = null;
  for (const bone of doc.bones) {
    const world = worlds.get(bone.id);
    if (!world) continue;
    const origin = apply(world, { x: 0, y: 0 });
    const tip = apply(world, { x: bone.length, y: 0 });
    const dOrigin = distance(p, origin);
    const dTip = distance(p, tip);
    if (dOrigin <= tol * 1.3 && (!handle || dOrigin < handle.d)) handle = { boneId: bone.id, part: "origin", d: dOrigin };
    if (dTip <= tol * 1.3 && (!handle || dTip < handle.d)) handle = { boneId: bone.id, part: "tip", d: dTip };
    const d = pointSegmentDistance(p, origin, tip);
    if (d <= tol && (!body || d < body.d)) body = { boneId: bone.id, d };
  }
  if (handle) return { boneId: handle.boneId, part: handle.part };
  if (body) return { boneId: body.boneId, part: "body" };
  return null;
}

function snapBoneEndpoint(doc: Doc, p: Vec2, tol: number): { boneId: string; point: Vec2 } | null {
  const worlds = worldMatrices(doc.bones);
  let best: { boneId: string; point: Vec2; d: number } | null = null;
  for (const bone of doc.bones) {
    const world = worlds.get(bone.id);
    if (!world) continue;
    for (const local of [
      { x: 0, y: 0 },
      { x: bone.length, y: 0 },
    ]) {
      const point = apply(world, local);
      const d = distance(p, point);
      if (d <= tol && (!best || d < best.d)) best = { boneId: bone.id, point, d };
    }
  }
  return best ? { boneId: best.boneId, point: best.point } : null;
}

function beginBone(p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const zoom = st.view.zoom;
  const hit = hitTestBone(doc, st.frame, st.mode, p, 12 / zoom);
  if (hit) {
    st.activeBoneId = hit.boneId;
    const bone = D.findBone(doc, hit.boneId);
    if (!bone) {
      g = null;
      touch();
      return;
    }
    if (st.mode === "rest") {
      const world = worldMatrices(doc.bones).get(bone.id) ?? IDENTITY;
      const origin = apply(world, { x: 0, y: 0 });
      const angularOffset = hit.part === "body" ? angleOf(world) - Math.atan2(p.y - origin.y, p.x - origin.x) : 0;
      g = {
        kind: "bone-drag",
        boneId: bone.id,
        part: hit.part,
        mode: "rest",
        frame: st.frame,
        activated: false,
        p0: p,
        angularOffset,
        originOffset: { x: origin.x - p.x, y: origin.y - p.y },
      };
    } else {
      const poses = poseMapAt(doc, st.frame);
      const world = worldMatrices(doc.bones, (id) => poses.get(id)).get(bone.id) ?? IDENTITY;
      const origin = apply(world, { x: 0, y: 0 });
      const part: "body" | "origin" = hit.part === "origin" ? "origin" : "body";
      g = {
        kind: "bone-drag",
        boneId: bone.id,
        part,
        mode: "anim",
        frame: st.frame,
        activated: false,
        p0: p,
        angularOffset: part === "body" ? angleOf(world) - Math.atan2(p.y - origin.y, p.x - origin.x) : 0,
        originOffset: { x: origin.x - p.x, y: origin.y - p.y },
      };
    }
    touch();
    return;
  }

  if (st.mode === "rest") {
    const snap = snapBoneEndpoint(doc, p, 14 / zoom);
    g = {
      kind: "bone-create",
      start: snap ? snap.point : p,
      current: p,
      parentId: snap ? snap.boneId : null,
    };
    touch();
  } else {
    if (st.activeBoneId) st.activeBoneId = null;
    g = null;
    touch();
    toast("No modo Animação a ferramenta Osso gira e move ossos. Para criar ossos, volte ao modo Repouso.", "info");
  }
}

function rotatePoseBy(p: Vec2, origin: Vec2, angularOffset: number, boneRotation: number, parentAngle: number): number {
  const docAngle = Math.atan2(p.y - origin.y, p.x - origin.x) + angularOffset;
  let r = docAngle - parentAngle - boneRotation;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function moveBoneDrag(bd: BoneDragGesture, p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  if (!bd.activated) {
    if (distance(bd.p0, p) * st.view.zoom < 3) return;
    bd.activated = true;
    pushHistory();
  }
  const bone = D.findBone(doc, bd.boneId);
  if (!bone) {
    g = null;
    return;
  }
  if (bd.mode === "rest") {
    if (bd.part === "origin") {
      D.setBoneRestOrigin(doc, bone.id, { x: p.x + bd.originOffset.x, y: p.y + bd.originOffset.y });
    } else if (bd.part === "tip") {
      D.setBoneRestTip(doc, bone.id, p);
    } else {
      const world = worldMatrices(doc.bones).get(bone.id) ?? IDENTITY;
      const origin = apply(world, { x: 0, y: 0 });
      const docAngle = Math.atan2(p.y - origin.y, p.x - origin.x) + bd.angularOffset;
      D.setBoneRestRotation(doc, bone.id, docAngle);
    }
    touch();
    return;
  }

  // Animation mode: every edit writes a keyframe at the gesture's frame.
  const poses = poseMapAt(doc, bd.frame);
  const worlds = worldMatrices(doc.bones, (id) => poses.get(id));
  const world = worlds.get(bone.id);
  if (!world) {
    g = null;
    return;
  }
  const origin = apply(world, { x: 0, y: 0 });
  const pose: Pose = { ...(poses.get(bone.id) ?? ZERO_POSE) };
  const parentWorld = bone.parentId ? worlds.get(bone.parentId) ?? null : null;
  if (bd.part === "origin") {
    const inv = parentWorld ? invert(parentWorld) : null;
    const target = { x: p.x + bd.originOffset.x, y: p.y + bd.originOffset.y };
    const q = inv ? apply(inv, target) : target;
    pose.dx = q.x - bone.x;
    pose.dy = q.y - bone.y;
  } else {
    const parentAngle = parentWorld ? angleOf(parentWorld) : 0;
    pose.rotation = rotatePoseBy(p, origin, bd.angularOffset, bone.rotation, parentAngle);
  }
  D.upsertKey(doc, bone.id, bd.frame, pose);
  touch();
}

function finishBoneCreate(bc: BoneCreateGesture): void {
  const st = getState();
  const doc = st.doc;
  const zoom = st.view.zoom;
  if (distance(bc.start, bc.current) * zoom < 8) return;
  pushHistory();
  const restWorlds = worldMatrices(doc.bones);
  const parentWorld = bc.parentId ? restWorlds.get(bc.parentId) ?? null : null;
  const local = docToLocal(parentWorld, bc.start);
  const ang = Math.atan2(bc.current.y - bc.start.y, bc.current.x - bc.start.x);
  const bone = D.newBone(D.nextBoneName(doc), {
    parentId: bc.parentId,
    x: local.x,
    y: local.y,
    rotation: localAngle(parentWorld, ang),
    length: Math.max(4, distance(bc.start, bc.current)),
  });
  D.insertBone(doc, bone);
  st.activeBoneId = bone.id;
  let boundName: string | null = null;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (layer && layer.isPart && !layer.boneId && layer.pivot && distance(layer.pivot, bc.start) * zoom <= 26) {
    D.bindLayer(doc, layer.id, bone.id);
    boundName = layer.name;
  }
  toast(
    boundName
      ? `Osso criado e vinculado a “${boundName}”.`
      : "Osso criado. Gire pelo corpo, mova a origem pelo círculo e ajuste o pai no painel Esqueleto.",
  );
}

/* --------------------------------------------------------------- pivots */

function beginPivot(p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const zoom = st.view.zoom;
  const tol = 11 / zoom;
  const matrices = buildLayerMatrices(doc, st.frame, st.mode);
  let best: { layerId: string; point: Vec2; d: number } | null = null;
  for (const layer of doc.layers) {
    if (!layer.pivot) continue;
    const m = matrices.get(layer.id) ?? IDENTITY;
    const point = apply(m, layer.pivot);
    const d = distance(p, point);
    if (d <= tol && (!best || d < best.d)) best = { layerId: layer.id, point, d };
  }
  if (best) {
    st.activeLayerId = best.layerId;
    g = {
      kind: "pivot-drag",
      layerId: best.layerId,
      p0: p,
      offset: { x: best.point.x - p.x, y: best.point.y - p.y },
      activated: false,
    };
    touch();
    return;
  }
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para definir o pivô.", "warn");
    return;
  }
  if (layer.locked || !layer.visible) {
    toast(`A camada “${layer.name}” está ${layer.locked ? "bloqueada" : "oculta"}.`, "warn");
    g = null;
    return;
  }
  const wasPart = layer.isPart;
  const inv = invert(matrices.get(layer.id) ?? IDENTITY) ?? IDENTITY;
  pushHistory();
  D.setLayerPivot(doc, layer.id, apply(inv, p));
  g = { kind: "pivot-drag", layerId: layer.id, p0: p, offset: { x: 0, y: 0 }, activated: true };
  touch();
  toast(
    wasPart
      ? `Pivô de “${layer.name}” definido. Arraste para ajustar.`
      : `“${layer.name}” marcada como parte e pivô definido. Arraste para ajustar.`,
  );
}

function movePivotDrag(pg: PivotGesture, p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, pg.layerId);
  if (!layer) {
    g = null;
    return;
  }
  if (!pg.activated) {
    if (distance(pg.p0, p) * st.view.zoom < 3) return;
    pg.activated = true;
    pushHistory();
  }
  const matrix = buildLayerMatrices(doc, st.frame, st.mode).get(layer.id) ?? IDENTITY;
  const inv = invert(matrix) ?? IDENTITY;
  D.setLayerPivot(doc, layer.id, apply(inv, { x: p.x + pg.offset.x, y: p.y + pg.offset.y }));
  touch();
}

/* ------------------------------------------------------------ balde de tinta, conta-gotas, varinha mágica */

interface ColorRegion {
  indices: number[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Região 4-conexa de pixels similares à cor do ponto inicial, dentro da tolerância
 * (por canal). Devolve os índices de pixel e o bounding box da região.
 */
function connectedRegion(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  startX: number,
  startY: number,
  tol: number,
): ColorRegion {
  const start = (startY * w + startX) * 4;
  const target = {
    r: data[start],
    g: data[start + 1],
    b: data[start + 2],
    a: data[start + 3],
  };
  const same = (i: number): boolean =>
    Math.abs(data[i] - target.r) <= tol &&
    Math.abs(data[i + 1] - target.g) <= tol &&
    Math.abs(data[i + 2] - target.b) <= tol &&
    Math.abs(data[i + 3] - target.a) <= tol;
  const visited = new Uint8Array(w * h);
  const indices: number[] = [];
  const queue: number[] = [startY * w + startX];
  visited[startY * w + startX] = 1;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    if (!same(idx)) continue;
    const cx = idx % w;
    const cy = Math.floor(idx / w);
    indices.push(idx);
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
    if (cx > 0) {
      const n = idx - 1;
      if (!visited[n]) {
        visited[n] = 1;
        queue.push(n);
      }
    }
    if (cx < w - 1) {
      const n = idx + 1;
      if (!visited[n]) {
        visited[n] = 1;
        queue.push(n);
      }
    }
    if (cy > 0) {
      const n = idx - w;
      if (!visited[n]) {
        visited[n] = 1;
        queue.push(n);
      }
    }
    if (cy < h - 1) {
      const n = idx + w;
      if (!visited[n]) {
        visited[n] = 1;
        queue.push(n);
      }
    }
  }
  return { indices, minX, minY, maxX, maxY };
}

function parseHexRgba(color: string): { r: number; g: number; b: number; a: number } {
  let c = color.trim();
  if (c.startsWith("#")) c = c.slice(1);
  if (c.length === 3) c = `${c[0]}${c[0]}${c[1]}${c[1]}${c[2]}${c[2]}`;
  const hex = Number.parseInt(c, 16);
  return {
    r: (hex >> 16) & 255,
    g: (hex >> 8) & 255,
    b: hex & 255,
    a: c.length === 8 ? hex & 255 : 255,
  };
}

function floodFillAt(p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para aplicar o balde de tinta.", "warn");
    return;
  }
  if (layer.locked || !layer.visible) {
    toast(`A camada “${layer.name}” não pode ser pintada.`, "warn");
    return;
  }
  const active = D.activeRasterOf(layer, st.frame);
  const rasterId = active.rasterId;
  if (!rasterId) {
    toast("A camada ativa não tem desenho neste quadro.", "warn");
    return;
  }
  const src = st.rasters.get(rasterId);
  if (!src) {
    toast("A camada ativa não tem desenho neste quadro.", "warn");
    return;
  }
  const x = Math.max(0, Math.min(doc.width - 1, Math.round(p.x)));
  const y = Math.max(0, Math.min(doc.height - 1, Math.round(p.y)));
  const tol = st.floodFillTolerance;

  // Snapshot first: everything below mutates a raster.
  pushHistory();
  const canvas = cloneCanvas(src);
  st.rasters.set(rasterId, canvas);
  const ctx = ctx2d(canvas);
  const imageData = ctx.getImageData(0, 0, doc.width, doc.height);
  const data = imageData.data;
  const region = connectedRegion(data, doc.width, doc.height, x, y, tol);
  const fill = parseHexRgba(st.color);
  for (const idx of region.indices) {
    const pi = idx * 4;
    data[pi] = fill.r;
    data[pi + 1] = fill.g;
    data[pi + 2] = fill.b;
    data[pi + 3] = fill.a;
  }
  ctx.putImageData(imageData, 0, 0);
  touch();
  scheduleAutoSave();
  toast("Área preenchida — Ctrl+Z para desfazer.");
}

function colorPickAt(p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer) return;
  const active = D.activeRasterOf(layer, st.frame);
  const src = active.rasterId ? st.rasters.get(active.rasterId) : undefined;
  if (!src) return;
  const x = Math.max(0, Math.min(doc.width - 1, Math.round(p.x)));
  const y = Math.max(0, Math.min(doc.height - 1, Math.round(p.y)));
  const data = ctx2d(src).getImageData(x, y, 1, 1).data;
  const color = data[3] === 255
    ? `#${((data[0] << 16) | (data[1] << 8) | data[2]).toString(16).padStart(6, "0")}`
    : `rgba(${data[0]},${data[1]},${data[2]},${(data[3] / 255).toFixed(2)})`;
  setColor(color);
  toast(`Cor amostrada: ${color}`);
}

function magicWandAt(p: Vec2): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, st.activeLayerId);
  if (!layer) return;
  const active = D.activeRasterOf(layer, st.frame);
  const src = active.rasterId ? st.rasters.get(active.rasterId) : undefined;
  if (!src) return;
  const x = Math.max(0, Math.min(doc.width - 1, Math.round(p.x)));
  const y = Math.max(0, Math.min(doc.height - 1, Math.round(p.y)));
  // Tolerância fixa de 40, apenas leitura: não modifica pixels, só define seleção.
  const region = connectedRegion(ctx2d(src).getImageData(0, 0, doc.width, doc.height).data, doc.width, doc.height, x, y, 40);
  if (region.maxX < 0) {
    st.selection = null;
    toast("Varinha mágica: nenhuma região similar encontrada.", "warn");
  } else {
    st.selection = {
      x: region.minX,
      y: region.minY,
      w: region.maxX - region.minX + 1,
      h: region.maxY - region.minY + 1,
    };
    toast(`Região selecionada: ${region.indices.length} px (${st.selection.w}×${st.selection.h}).`);
  }
  touch();
  // A varinha mágica é de uso único: sai do modo automaticamente para não ficar "grudada"
  // esperando outro clique. Isso também resolve o fato de Ctrl+Z não "tirar" a varinha,
  // pois não há nada no histórico para desfazer.
  setTool("select");
}
