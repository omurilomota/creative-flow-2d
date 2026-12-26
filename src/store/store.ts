/**
 * Application store: a tiny mutable store + useSyncExternalStore.
 * History uses whole-document snapshots with copy-on-write rasters:
 * a raster canvas is cloned before it is modified, so snapshots stay intact.
 */
import { useSyncExternalStore } from "react";
import type { Doc, Pose, RasterId, Rect } from "../model/types";
import { LIMITS } from "../model/types";
import * as D from "../model/document";
import {
  defaultModeForStep,
  defaultToolForStep,
  type StepId,
  type ToolId,
} from "../model/flow";
import type { EditMode } from "../model/renderPlan";
import { poseAtFrame, sampleTrack } from "../model/transform";
import { buildDemoDoc, type DemoVariant } from "../model/demo";
import {
  PROJECT_FORMAT,
  PROJECT_FORMAT_VERSION,
  normalizeDoc,
  type ProjectFile,
  type SavedRaster,
} from "../model/serialize";
import { autoColumns, buildZip, frameFileName, sanitizeBaseName } from "../model/exportPlan";
import { paintDemoRasters } from "../render/demoPaint";
import {
  canvasToBlob,
  cloneCanvas,
  createCanvas,
  cropCanvas,
  ctx2d,
  downloadBlob,
  downloadText,
  loadImageFile,
  loadImageFromDataURL,
  rasterBounds,
  readFileText,
  type RasterMap,
} from "../render/raster";
import { renderFrameToCanvas, renderSheetToCanvas } from "../render/render";

export type ExportKind = "png" | "sheet" | "sequence" | "godot";

export interface ExportConfig {
  kind: ExportKind;
  scale: number;
  padding: number;
  columns: number;
  columnsAuto: boolean;
}

export interface ToastItem {
  id: number;
  text: string;
  kind: "info" | "warn";
}

interface Snapshot {
  doc: Doc;
  rasters: Map<RasterId, HTMLCanvasElement>;
}

export interface AppState {
  doc: Doc;
  rasters: Map<RasterId, HTMLCanvasElement>;
  frame: number;
  playing: boolean;
  mode: EditMode;
  step: StepId;
  tool: ToolId;
  color: string;
  brushSize: number;
  pencilSize: number;
  eraserSize: number;
  selection: Rect | null;
  activeLayerId: string | null;
  activeBoneId: string | null;
  view: { zoom: number; panX: number; panY: number };
  viewport: { w: number; h: number };
  pendingFit: boolean;
  onion: boolean;
  timelineOpen: boolean;
  exportCfg: ExportConfig;
  toasts: ToastItem[];
  dialog: "new" | "help" | null;
  dismissedHints: string[];
  past: Snapshot[];
  future: Snapshot[];
  rev: number;
}

const HISTORY_LIMIT = 60;

function topLayerId(doc: Doc): string | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const l = doc.layers[i];
    if (l.visible && (l.image || D.celModeOf(l))) return l.id;
  }
  return doc.layers.length > 0 ? doc.layers[doc.layers.length - 1].id : null;
}

function baseState(): AppState {
  return {
    doc: D.createDoc({ name: "Sem título", width: 512, height: 512 }),
    rasters: new Map(),
    frame: 0,
    playing: false,
    mode: "rest",
    step: "art",
    tool: "brush",
    color: "#7c8cff",
    brushSize: 10,
    pencilSize: 1,
    eraserSize: 16,
    selection: null,
    activeLayerId: null,
    activeBoneId: null,
    view: { zoom: 1, panX: 0, panY: 0 },
    viewport: { w: 0, h: 0 },
    pendingFit: true,
    onion: false,
    timelineOpen: false,
    exportCfg: { kind: "sheet", scale: 1, padding: 8, columns: 6, columnsAuto: true },
    toasts: [],
    dialog: null,
    dismissedHints: [],
    past: [],
    future: [],
    rev: 0,
  };
}

function bootstrap(): AppState {
  const st = baseState();
  try {
    const doc = buildDemoDoc("rigged");
    const rasters: RasterMap = new Map();
    paintDemoRasters(doc, rasters);
    st.doc = doc;
    st.rasters = rasters;
    st.step = "anim";
    st.mode = "anim";
    st.tool = defaultToolForStep("anim");
    st.timelineOpen = true;
    st.activeLayerId = topLayerId(doc);
    st.activeBoneId = doc.bones[0]?.id ?? null;
    st.frame = 6;
  } catch {
    // If the environment has no canvas support we still start with a valid doc.
  }
  return st;
}

let s: AppState = bootstrap();
const listeners = new Set<() => void>();

export function getState(): AppState {
  return s;
}

export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Publish a mutation: new state identity so React re-renders. */
export function touch(): void {
  s = { ...s, rev: s.rev + 1 };
  for (const cb of listeners) cb();
}

/* ------------------------------------------------------------- history */

function snapshot(): Snapshot {
  return { doc: structuredClone(s.doc), rasters: new Map(s.rasters) };
}

export function pushHistory(): void {
  s.past.push(snapshot());
  if (s.past.length > HISTORY_LIMIT) s.past.shift();
  s.future = [];
}

function reconcile(): void {
  if (!D.findLayer(s.doc, s.activeLayerId)) s.activeLayerId = topLayerId(s.doc);
  if (!D.findBone(s.doc, s.activeBoneId)) s.activeBoneId = s.doc.bones[0]?.id ?? null;
  s.frame = D.clampFrame(s.frame, s.doc);
  if (s.selection && !D.clampRect(s.selection, s.doc)) s.selection = null;
}

export function undo(): void {
  const snap = s.past.pop();
  if (!snap) return;
  stopPlayback();
  s.future.push(snapshot());
  s.doc = snap.doc;
  s.rasters = new Map(snap.rasters);
  reconcile();
  touch();
}

export function redo(): void {
  const snap = s.future.pop();
  if (!snap) return;
  stopPlayback();
  s.past.push(snapshot());
  s.doc = snap.doc;
  s.rasters = new Map(snap.rasters);
  reconcile();
  touch();
}

export function canUndo(): boolean {
  return s.past.length > 0;
}

export function canRedo(): boolean {
  return s.future.length > 0;
}

/* --------------------------------------------------------------- toasts */

let toastSeq = 0;

export function toast(text: string, kind: "info" | "warn" = "info"): void {
  const id = (toastSeq += 1);
  s.toasts = [...s.toasts.slice(-1), { id, text, kind }];
  touch();
  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      if (s.toasts.some((t) => t.id === id)) {
        s.toasts = s.toasts.filter((t) => t.id !== id);
        touch();
      }
    }, 3600);
  }
}

/* ------------------------------------------------------------ UI state */

export function setStep(step: StepId): void {
  s.step = step;
  s.tool = defaultToolForStep(step);
  s.mode = defaultModeForStep(step);
  s.timelineOpen = step === "anim" || step === "export";
  if (step !== "export" && s.playing) stopPlayback();
  touch();
}

export function setTool(tool: ToolId): void {
  s.tool = tool;
  touch();
}

export function setMode(mode: EditMode): void {
  s.mode = mode;
  touch();
}

export function setDialog(dialog: AppState["dialog"]): void {
  s.dialog = dialog;
  touch();
}

export function dismissHint(key: string): void {
  if (!s.dismissedHints.includes(key)) s.dismissedHints = [...s.dismissedHints, key];
  touch();
}

export function toggleOnion(): void {
  s.onion = !s.onion;
  touch();
}

export function toggleTimeline(): void {
  s.timelineOpen = !s.timelineOpen;
  touch();
}

export function setExportCfg(patch: Partial<ExportConfig>): void {
  s.exportCfg = { ...s.exportCfg, ...patch };
  touch();
}

export function setBrushSize(v: number): void {
  s.brushSize = Math.max(1, Math.min(200, Math.round(v)));
  touch();
}

export function setPencilSize(v: number): void {
  s.pencilSize = Math.max(1, Math.min(16, Math.round(v)));
  touch();
}

export function setEraserSize(v: number): void {
  s.eraserSize = Math.max(2, Math.min(240, Math.round(v)));
  touch();
}

export function setColor(color: string): void {
  s.color = color;
  touch();
}

export function renameProject(name: string): void {
  s.doc.name = name.slice(0, 60);
  touch();
}

/* ---------------------------------------------------------------- view */

export function setViewport(w: number, h: number): void {
  const prev = s.viewport;
  if (prev.w === w && prev.h === h) return;
  s.viewport = { w, h };
  if (s.pendingFit) {
    fitView();
    return;
  }
  // Keep the artwork centred when panels open/close and the canvas resizes.
  if (prev.w > 0 && prev.h > 0) {
    s.view = {
      ...s.view,
      panX: s.view.panX + (w - prev.w) / 2,
      panY: s.view.panY + (h - prev.h) / 2,
    };
  }
  touch();
}

export function fitView(): void {
  const { w, h } = s.viewport;
  const doc = s.doc;
  if (w <= 0 || h <= 0) {
    s.pendingFit = true;
    return;
  }
  const zoom = Math.max(0.05, Math.min(8, Math.min((w - 96) / doc.width, (h - 96) / doc.height)));
  s.view = {
    zoom,
    panX: Math.round((w - doc.width * zoom) / 2),
    panY: Math.round((h - doc.height * zoom) / 2),
  };
  s.pendingFit = false;
  touch();
}

export function zoomAt(cx: number, cy: number, factor: number): void {
  const z = Math.max(0.05, Math.min(16, s.view.zoom * factor));
  const k = z / s.view.zoom;
  s.view = {
    zoom: z,
    panX: cx - (cx - s.view.panX) * k,
    panY: cy - (cy - s.view.panY) * k,
  };
  touch();
}

export function zoomBy(factor: number): void {
  const { w, h } = s.viewport;
  if (w <= 0 || h <= 0) {
    zoomTo(s.view.zoom * factor);
    return;
  }
  zoomAt(w / 2, h / 2, factor);
}

export function zoomTo(zoom: number): void {
  const { w, h } = s.viewport;
  if (w <= 0) {
    s.view = { ...s.view, zoom: Math.max(0.05, Math.min(16, zoom)) };
    touch();
    return;
  }
  zoomAt(w / 2, h / 2, Math.max(0.05, Math.min(16, zoom)) / s.view.zoom);
}

export function panBy(dx: number, dy: number): void {
  s.view = { ...s.view, panX: s.view.panX + dx, panY: s.view.panY + dy };
  touch();
}

/* ----------------------------------------------------------- playback */

let rafId: number | null = null;
let lastTime = 0;
let acc = 0;

function stopPlayback(): void {
  s.playing = false;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

export function setFrame(frame: number): void {
  s.frame = D.clampFrame(frame, s.doc);
  poseEditKeys.clear();
  touch();
}

export function nextFrame(): void {
  setFrame(s.frame + 1 > s.doc.anim.duration - 1 ? s.frame : s.frame + 1);
}

export function prevFrame(): void {
  setFrame(s.frame - 1 < 0 ? 0 : s.frame - 1);
}

export function firstFrame(): void {
  setFrame(0);
}

export function lastFrame(): void {
  setFrame(s.doc.anim.duration - 1);
}

export function play(): void {
  if (s.playing) return;
  if (s.doc.anim.duration <= 1) {
    toast("A animação tem apenas 1 quadro. Aumente a duração para reproduzir.", "warn");
    return;
  }
  s.playing = true;
  s.mode = "anim";
  if (s.step !== "anim" && s.step !== "export") {
    s.step = "anim";
    s.tool = defaultToolForStep("anim");
  }
  s.timelineOpen = true;
  lastTime = performance.now();
  acc = 0;
  touch();
  if (rafId === null) rafId = requestAnimationFrame(tick);
}

export function pause(): void {
  if (!s.playing) return;
  stopPlayback();
  touch();
}

export function togglePlay(): void {
  if (s.playing) pause();
  else play();
}

function tick(now: number): void {
  rafId = null;
  if (!s.playing) return;
  const dt = Math.min(250, Math.max(0, now - lastTime));
  lastTime = now;
  acc += dt;
  const frameMs = 1000 / Math.max(1, s.doc.anim.fps);
  let changed = false;
  while (acc >= frameMs) {
    acc -= frameMs;
    const last = s.doc.anim.duration - 1;
    let f = s.frame + 1;
    if (f > last) {
      if (s.doc.anim.loop) f = 0;
      else {
        f = last;
        s.playing = false;
      }
    }
    s.frame = f;
    changed = true;
    if (!s.playing) break;
  }
  if (changed) touch();
  if (s.playing && rafId === null) rafId = requestAnimationFrame(tick);
}

/* ------------------------------------------------------------- project */

function resetForProject(doc: Doc, rasters: RasterMap, startStep: StepId, startFrame: number): void {
  stopPlayback();
  s.doc = doc;
  s.rasters = rasters;
  s.frame = D.clampFrame(startFrame, doc);
  s.step = startStep;
  s.mode = defaultModeForStep(startStep);
  s.tool = defaultToolForStep(startStep);
  s.selection = null;
  s.activeLayerId = topLayerId(doc);
  s.activeBoneId = doc.bones[0]?.id ?? null;
  s.past = [];
  s.future = [];
  s.onion = false;
  s.timelineOpen = startStep === "anim" || startStep === "export";
  s.exportCfg = { ...s.exportCfg, columnsAuto: true };
  s.dialog = null;
  s.pendingFit = true;
  if (s.viewport.w > 0) fitView();
  else touch();
}

export function newProject(width: number, height: number, name = "Sem título"): void {
  const w = Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, Math.round(width)));
  const h = Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, Math.round(height)));
  const doc = D.createDoc({ name: name.trim() || "Sem título", width: w, height: h, fps: 12, duration: 24 });
  D.insertLayer(doc, D.newLayer("Camada 1"));
  resetForProject(doc, new Map(), "art", 0);
  toast(`Novo documento ${w}×${h}. Desenhe ou importe sua arte.`);
}

export function loadDemo(variant: DemoVariant): void {
  const doc = buildDemoDoc(variant);
  const rasters: RasterMap = new Map();
  paintDemoRasters(doc, rasters);
  resetForProject(doc, rasters, variant === "rigged" ? "anim" : "layers", variant === "rigged" ? 6 : 0);
  toast(
    variant === "rigged"
      ? "Exemplo carregado: pressione Reproduzir na linha do tempo."
      : "Peças soltas em uma única camada: use a Seleção (S) para separar cada parte.",
  );
}

export async function saveProject(): Promise<void> {
  try {
    const doc = s.doc;
    const out: Record<string, SavedRaster> = {};
    for (const id of D.collectRasterIds(doc)) {
      const canvas = s.rasters.get(id);
      if (!canvas) continue;
      const bounds = rasterBounds(canvas);
      if (!bounds) continue;
      out[id] = {
        x: bounds.x,
        y: bounds.y,
        w: bounds.w,
        h: bounds.h,
        png: cropCanvas(canvas, bounds).toDataURL("image/png"),
      };
    }
    const file: ProjectFile = {
      format: PROJECT_FORMAT,
      formatVersion: PROJECT_FORMAT_VERSION,
      savedAt: new Date().toISOString(),
      doc,
      rasters: out,
    };
    downloadText(JSON.stringify(file), `${sanitizeBaseName(doc.name)}.cflow.json`, "application/json");
    toast("Projeto salvo no seu computador (.cflow.json).");
  } catch {
    toast("Não foi possível salvar o projeto.", "warn");
  }
}

export async function openProjectFile(file: File): Promise<void> {
  try {
    const text = await readFileText(file);
    const raw = JSON.parse(text) as Partial<ProjectFile>;
    if (!raw || raw.format !== PROJECT_FORMAT) {
      toast("Este arquivo não é um projeto do Creative Flow 2D.", "warn");
      return;
    }
    const doc = normalizeDoc(raw.doc);
    if (!doc) {
      toast("Projeto inválido: não foi possível ler o documento.", "warn");
      return;
    }
    const rasters: RasterMap = new Map();
    for (const [id, saved] of Object.entries(raw.rasters ?? {})) {
      if (!saved || typeof saved.png !== "string") continue;
      const img = await loadImageFromDataURL(saved.png);
      const canvas = createCanvas(doc.width, doc.height);
      ctx2d(canvas).drawImage(img, saved.x ?? 0, saved.y ?? 0);
      rasters.set(id, canvas);
    }
    for (const id of D.collectRasterIds(doc)) {
      if (!rasters.has(id)) rasters.set(id, createCanvas(doc.width, doc.height));
    }
    const startStep: StepId = doc.bones.length > 0 ? "anim" : doc.anim.tracks.length > 0 ? "anim" : doc.layers.length > 1 ? "layers" : "art";
    resetForProject(doc, rasters, startStep, 0);
    toast(`Projeto “${doc.name}” aberto: ${doc.layers.length} camadas, ${doc.bones.length} ossos.`);
  } catch {
    toast("Não foi possível abrir o arquivo do projeto.", "warn");
  }
}

/* -------------------------------------------------------------- layers */

function nextLayerName(doc: Doc): string {
  const names = new Set(doc.layers.map((l) => l.name));
  for (let i = 1; i < 999; i++) {
    const n = `Camada ${i}`;
    if (!names.has(n)) return n;
  }
  return "Camada";
}

export function selectLayer(id: string | null): void {
  s.activeLayerId = id;
  touch();
}

export function selectBone(id: string | null): void {
  s.activeBoneId = id;
  touch();
}

export function addLayer(): void {
  pushHistory();
  const doc = s.doc;
  const layer = D.newLayer(nextLayerName(doc));
  const at = s.activeLayerId ? D.layerIndex(doc, s.activeLayerId) + 1 : doc.layers.length;
  D.insertLayer(doc, layer, at);
  s.activeLayerId = layer.id;
  touch();
  toast(`Camada “${layer.name}” criada.`);
}

export function deleteLayer(id: string): void {
  const layer = D.findLayer(s.doc, id);
  if (!layer) return;
  pushHistory();
  D.removeLayer(s.doc, id);
  // Descarta do mapa os rasters que só esta camada referenciava (image e cels).
  const layerRasters = new Set<RasterId>();
  if (layer.image) layerRasters.add(layer.image);
  for (const celId of Object.values(layer.cels)) if (celId) layerRasters.add(celId);
  const stillReferenced = D.collectRasterIds(s.doc);
  for (const rasterId of layerRasters) {
    if (!stillReferenced.has(rasterId)) s.rasters.delete(rasterId);
  }
  if (s.activeLayerId === id) s.activeLayerId = topLayerId(s.doc);
  reconcile();
  touch();
  toast(`Camada “${layer.name}” excluída — Ctrl+Z para desfazer.`);
}

export function renameLayer(id: string, name: string): void {
  D.renameLayer(s.doc, id, name);
  touch();
}

export function toggleLayerVisible(id: string): void {
  const layer = D.findLayer(s.doc, id);
  if (!layer) return;
  pushHistory();
  layer.visible = !layer.visible;
  touch();
}

export function toggleLayerLocked(id: string): void {
  const layer = D.findLayer(s.doc, id);
  if (!layer) return;
  pushHistory();
  layer.locked = !layer.locked;
  touch();
}

export function moveLayerBy(id: string, dir: 1 | -1): void {
  const i = D.layerIndex(s.doc, id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= s.doc.layers.length) return;
  pushHistory();
  D.moveLayer(s.doc, id, dir);
  touch();
}

export function setLayerPart(layerId: string, isPart: boolean): void {
  const layer = D.findLayer(s.doc, layerId);
  if (!layer || layer.isPart === isPart) return;
  pushHistory();
  D.markPart(s.doc, layerId, isPart);
  touch();
  toast(isPart ? `“${layer.name}” marcada como parte.` : `“${layer.name}” não é mais uma parte.`);
}

export function bindToBone(layerId: string, boneId: string | null): void {
  const layer = D.findLayer(s.doc, layerId);
  if (!layer || layer.boneId === boneId) return;
  pushHistory();
  D.bindLayer(s.doc, layerId, boneId);
  touch();
  const bone = D.findBone(s.doc, boneId);
  toast(bone ? `“${layer.name}” agora segue o osso “${bone.name}”.` : `“${layer.name}” não segue mais nenhum osso.`);
}

export function clearLayerPivot(layerId: string): void {
  const layer = D.findLayer(s.doc, layerId);
  if (!layer || !layer.pivot) return;
  pushHistory();
  D.setLayerPivot(s.doc, layerId, null);
  touch();
}

/** Cut-a-rectangle-into-a-new-layer, without destroying the original art. */
export function separateSelection(): void {
  const doc = s.doc;
  const layer = D.findLayer(doc, s.activeLayerId);
  const rect = s.selection ? D.clampRect(s.selection, doc) : null;
  if (!layer) {
    toast("Selecione uma camada primeiro.", "warn");
    return;
  }
  if (!rect) {
    toast("Faça uma seleção retangular com a ferramenta Seleção (S).", "warn");
    return;
  }
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  const active = D.activeRasterOf(layer, s.frame);
  const src = active.rasterId ? s.rasters.get(active.rasterId) : undefined;
  if (!active.rasterId || !src) {
    toast("A camada ativa não tem desenho neste quadro.", "warn");
    return;
  }
  pushHistory();
  const cut = createCanvas(doc.width, doc.height);
  ctx2d(cut).drawImage(src, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
  const work = cloneCanvas(src);
  s.rasters.set(active.rasterId, work);
  ctx2d(work).clearRect(rect.x, rect.y, rect.w, rect.h);
  const rasterId = D.uid("img");
  s.rasters.set(rasterId, cut);
  const name = D.uniqueLayerName(doc, "Parte");
  const nl = D.newLayer(name, {
    image: rasterId,
    isPart: true,
    pivot: { x: Math.round(rect.x + rect.w / 2), y: Math.round(rect.y + rect.h / 2) },
  });
  D.insertLayer(doc, nl, D.layerIndex(doc, layer.id) + 1);
  s.activeLayerId = nl.id;
  s.selection = null;
  touch();
  toast(`“${name}” separada em uma nova camada. Ajuste o pivô no ombro/quadril.`);
}

export function clearSelection(): void {
  s.selection = null;
  touch();
}

export function clearSelectionPixels(): void {
  const doc = s.doc;
  const layer = D.findLayer(doc, s.activeLayerId);
  const rect = s.selection ? D.clampRect(s.selection, doc) : null;
  if (!layer || !rect) return;
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  const active = D.activeRasterOf(layer, s.frame);
  const src = active.rasterId ? s.rasters.get(active.rasterId) : undefined;
  if (!active.rasterId || !src) return;
  pushHistory();
  const work = cloneCanvas(src);
  s.rasters.set(active.rasterId, work);
  ctx2d(work).clearRect(rect.x, rect.y, rect.w, rect.h);
  touch();
  toast("Pixels da seleção apagados — Ctrl+Z para desfazer.");
}

export async function importImageFile(file: File): Promise<void> {
  try {
    const img = await loadImageFile(file);
    const doc = s.doc;
    pushHistory();
    const canvas = createCanvas(doc.width, doc.height);
    ctx2d(canvas).drawImage(img, Math.round((doc.width - img.naturalWidth) / 2), Math.round((doc.height - img.naturalHeight) / 2));
    const rasterId = D.uid("img");
    s.rasters.set(rasterId, canvas);
    const base = file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Imagem";
    const layer = D.newLayer(D.uniqueLayerName(doc, base), { image: rasterId });
    const at = s.activeLayerId ? D.layerIndex(doc, s.activeLayerId) + 1 : doc.layers.length;
    D.insertLayer(doc, layer, at);
    s.activeLayerId = layer.id;
    touch();
    if (img.naturalWidth > doc.width || img.naturalHeight > doc.height) {
      toast(`PNG importado como “${layer.name}”. A imagem é maior que o documento e foi cortada nas bordas.`, "warn");
    } else {
      toast(`PNG importado como camada “${layer.name}”.`);
    }
  } catch {
    toast("Não foi possível abrir este arquivo como imagem.", "warn");
  }
}

export function applyDocSize(width: number, height: number): void {
  const w = Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, Math.round(width)));
  const h = Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, Math.round(height)));
  const doc = s.doc;
  if (w === doc.width && h === doc.height) return;
  pushHistory();
  for (const [id, canvas] of [...s.rasters]) {
    const c = createCanvas(w, h);
    ctx2d(c).drawImage(canvas, 0, 0);
    s.rasters.set(id, c);
  }
  doc.width = w;
  doc.height = h;
  s.selection = null;
  s.pendingFit = true;
  if (s.viewport.w > 0) fitView();
  else touch();
  toast(`Documento redimensionado para ${w}×${h} (arte ancorada no canto superior esquerdo).`);
}

/* --------------------------------------------------------------- bones */

export function deleteBone(boneId: string): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone) return;
  pushHistory();
  D.removeBone(s.doc, boneId);
  reconcile();
  touch();
  toast(`Osso “${bone.name}” removido. Filhos foram reconectados ao osso pai.`);
}

export function reparentBone(boneId: string, parentId: string | null): void {
  pushHistory();
  if (D.reparentBone(s.doc, boneId, parentId)) {
    touch();
    toast("Hierarquia atualizada. A posição de repouso do osso foi mantida.");
  } else {
    s.past.pop(); // nothing changed: drop the empty history entry
    touch();
    toast("Não é possível: um osso não pode ser filho de si mesmo nem de um descendente.", "warn");
  }
}

export function renameBone(boneId: string, name: string): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone) return;
  bone.name = name.slice(0, 60) || "Osso";
  touch();
}

export function setBoneLength(boneId: string, length: number): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone || !Number.isFinite(length)) return;
  pushHistory();
  bone.length = Math.max(4, Math.min(LIMITS.maxSize, length));
  touch();
}

/** Create a bone at the active layer's pivot (parent: none). */
export function createBoneAtPivot(layerId?: string): void {
  const doc = s.doc;
  const layer = D.findLayer(doc, layerId ?? s.activeLayerId);
  if (!layer || !layer.pivot) {
    toast("Defina um pivô para esta camada antes de criar um osso.", "warn");
    return;
  }
  pushHistory();
  if (!layer.isPart) D.markPart(doc, layer.id, true);
  const bone = D.newBone(D.nextBoneName(doc), { x: layer.pivot.x, y: layer.pivot.y, rotation: 0, length: 70 });
  D.insertBone(doc, bone);
  D.bindLayer(doc, layer.id, bone.id);
  s.activeBoneId = bone.id;
  s.step = s.step === "art" || s.step === "layers" ? "rig" : s.step;
  s.mode = s.step === "anim" || s.step === "export" ? "anim" : "rest";
  touch();
  toast(`Osso “${bone.name}” criado no pivô e vinculado a “${layer.name}”. Aponte-o na direção da parte.`);
}

/** Change the rest angle (document-space degrees) of a bone. */
export function setBoneRestAngleDeg(boneId: string, deg: number): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone || !Number.isFinite(deg)) return;
  pushHistory();
  D.setBoneRestRotation(s.doc, boneId, (deg * Math.PI) / 180);
  touch();
}

/** Move the rest origin of the layer's bone onto its pivot. */
export function reanchorBoneToPivot(layerId: string): void {
  const layer = D.findLayer(s.doc, layerId);
  const bone = D.findBone(s.doc, layer?.boneId);
  if (!layer || !layer.pivot || !bone) return;
  pushHistory();
  D.setBoneRestOrigin(s.doc, bone.id, layer.pivot);
  touch();
  toast(`Origem do osso “${bone.name}” movida para o pivô de “${layer.name}”.`);
}

/* ----------------------------------------------------------- animation */

export function setFps(v: number): void {
  if (!Number.isFinite(v)) return;
  const n = Math.max(LIMITS.minFps, Math.min(LIMITS.maxFps, Math.round(v)));
  if (n === s.doc.anim.fps) return;
  pushHistory();
  D.setAnimSettings(s.doc, { fps: n });
  touch();
}

export function setDuration(v: number): void {
  if (!Number.isFinite(v)) return;
  const n = Math.max(LIMITS.minDuration, Math.min(LIMITS.maxDuration, Math.round(v)));
  if (n === s.doc.anim.duration) return;
  pushHistory();
  D.setAnimSettings(s.doc, { duration: n });
  s.frame = D.clampFrame(s.frame, s.doc);
  reconcile();
  touch();
}

export function setLoop(v: boolean): void {
  if (s.doc.anim.loop === v) return;
  pushHistory();
  D.setAnimSettings(s.doc, { loop: v });
  touch();
}

/** Pose of a bone at the current frame (keyed value or interpolated). */
export function bonePoseNow(boneId: string): Pose {
  const track = s.doc.anim.tracks.find((t) => t.boneId === boneId);
  return sampleTrack(track?.keys ?? [], s.frame);
}

export function boneHasKeyNow(boneId: string): boolean {
  const track = s.doc.anim.tracks.find((t) => t.boneId === boneId);
  return D.getKeyAt(track, s.frame) !== undefined;
}

function poseDiffers(existing: Pose | undefined, pose: Pose): boolean {
  if (!existing) return true;
  const near = (a: number, b: number, eps: number) => Math.abs(a - b) > eps;
  return (
    near(existing.dx, pose.dx, 0.005) ||
    near(existing.dy, pose.dy, 0.005) ||
    near(existing.rotation, pose.rotation, 0.00005) ||
    near(existing.scaleX, pose.scaleX, 0.0005) ||
    near(existing.scaleY, pose.scaleY, 0.0005)
  );
}

/**
 * Write a pose as a keyframe at the current frame.
 * `history = false` is used by canvas drags (history is pushed once on grab).
 */
export function keyPoseAtFrame(boneId: string, pose: Pose, history = true): boolean {
  if (s.mode !== "anim") return false;
  if (!D.findBone(s.doc, boneId)) return false;
  const track = D.getTrack(s.doc, boneId, false);
  if (!poseDiffers(D.getKeyAt(track, s.frame), pose)) return false;
  if (history) pushHistory();
  D.upsertKey(s.doc, boneId, s.frame, pose);
  touch();
  return true;
}

/** Chaves (boneId:frame) já historizadas na rodada atual de edição numérica de pose. */
let poseEditKeys = new Set<string>();

/** Numeric edit of a single pose channel (delta-like UI fields). */
export function setBonePoseChannel(boneId: string, channel: keyof Pose, value: number): void {
  if (!Number.isFinite(value)) return;
  if (s.mode !== "anim") {
    toast("Alterne para o modo Animação para editar a pose.", "warn");
    return;
  }
  const pose: Pose = { ...bonePoseNow(boneId), [channel]: value };
  const track = D.getTrack(s.doc, boneId, false);
  if (!poseDiffers(D.getKeyAt(track, s.frame), pose)) return;
  const key = `${boneId}:${s.frame}`;
  if (!poseEditKeys.has(key)) {
    poseEditKeys.add(key);
    pushHistory(); // um único nível de desfazer por osso/quadro nesta rodada de edição
  }
  keyPoseAtFrame(boneId, pose, false);
}

export function recordCurrentPose(): void {
  const boneId = s.activeBoneId;
  if (!boneId) {
    toast("Selecione um osso para gravar a pose.", "warn");
    return;
  }
  if (s.mode !== "anim") {
    toast("A gravação de poses acontece no modo Animação.", "warn");
    return;
  }
  const pose = bonePoseNow(boneId);
  const existed = boneHasKeyNow(boneId);
  pushHistory();
  D.upsertKey(s.doc, boneId, s.frame, pose);
  touch();
  toast(existed ? `Pose regravada no quadro ${s.frame}.` : `Pose gravada no quadro ${s.frame}.`);
}

export function removeKeyAtFrame(boneId: string, frame = s.frame): void {
  pushHistory();
  if (D.removeKeyAt(s.doc, boneId, frame)) {
    touch();
    toast(`Chave do quadro ${frame} removida.`);
  } else {
    s.past.pop();
    touch();
    toast("Este osso não tem chave neste quadro.", "warn");
  }
}

export function addHoldKey(boneId: string, frame: number): void {
  if (!D.findBone(s.doc, boneId)) return;
  const f = D.clampFrame(frame, s.doc);
  const pose = poseAtFrame(s.doc, boneId, f);
  const track = s.doc.anim.tracks.find((t) => t.boneId === boneId);
  const had = D.getKeyAt(track, f) !== undefined;
  pushHistory();
  D.upsertKey(s.doc, boneId, f, pose);
  s.frame = f;
  s.activeBoneId = boneId;
  s.mode = "anim";
  touch();
  toast(had ? `Chave do quadro ${f} regravada.` : `Chave adicionada no quadro ${f} (segura a pose interpolada).`);
}

let poseClipboard: Record<string, Pose> | null = null;

export function hasPoseClipboard(): boolean {
  return poseClipboard !== null && Object.keys(poseClipboard).length > 0;
}

export function copyPose(): void {
  const poses = D.capturePose(s.doc, s.frame);
  poseClipboard = poses;
  const n = Object.keys(poses).length;
  touch();
  toast(n > 0 ? `Pose do quadro ${s.frame} copiada (${n} ${n === 1 ? "osso" : "ossos"}).` : "Nenhum osso com chave neste quadro.", n === 0 ? "warn" : "info");
}

export function pastePose(): void {
  if (!poseClipboard || Object.keys(poseClipboard).length === 0) {
    toast("Copie uma pose primeiro (Copiar pose).", "warn");
    return;
  }
  if (s.mode !== "anim") {
    toast("Cole poses no modo Animação.", "warn");
    return;
  }
  pushHistory();
  const n = D.applyPose(s.doc, s.frame, poseClipboard);
  touch();
  toast(`Pose colada no quadro ${s.frame} (${n} ${n === 1 ? "osso" : "ossos"}).`);
}

/* ------------------------------------------------------- frame-by-frame */

export function enableCelMode(): void {
  const layer = D.findLayer(s.doc, s.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para animar quadro a quadro.", "warn");
    return;
  }
  if (D.celModeOf(layer)) return;
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  pushHistory();
  const doc = s.doc;
  const src = layer.image ? s.rasters.get(layer.image) : undefined;
  const cel = createCanvas(doc.width, doc.height);
  if (src) ctx2d(cel).drawImage(src, 0, 0);
  const id = D.uid("cel");
  s.rasters.set(id, cel);
  layer.cels[String(s.frame)] = id;
  if (s.tool !== "brush" && s.tool !== "pencil" && s.tool !== "eraser") s.tool = "brush";
  s.mode = "anim";
  touch();
  toast(`Quadro a quadro ativado em “${layer.name}”: cel criado no quadro ${s.frame}. Desenhe para alterar só este quadro.`);
}

export function addCelAtFrame(frame = s.frame): void {
  const layer = D.findLayer(s.doc, s.activeLayerId);
  if (!layer) {
    toast("Selecione uma camada para criar cels.", "warn");
    return;
  }
  if (!D.celModeOf(layer)) {
    enableCelMode();
    return;
  }
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  const doc = s.doc;
  const f = D.clampFrame(frame, doc);
  s.frame = f;
  if (layer.cels[String(f)]) {
    touch();
    toast(`O quadro ${f} já tem um cel nesta camada.`);
    return;
  }
  const frames = D.celFrameList(layer);
  const prev = frames.filter((k) => k < f).pop();
  const srcId = prev !== undefined ? layer.cels[String(prev)] : layer.image;
  const src = srcId ? s.rasters.get(srcId) : undefined;
  pushHistory();
  const cel = createCanvas(doc.width, doc.height);
  if (src) ctx2d(cel).drawImage(src, 0, 0);
  const id = D.uid("cel");
  s.rasters.set(id, cel);
  layer.cels[String(f)] = id;
  s.mode = "anim";
  touch();
  toast(`Cel criado no quadro ${f}${src ? " (cópia do anterior)" : ""}.`);
}

export function removeAllCels(): void {
  const layer = D.findLayer(s.doc, s.activeLayerId);
  if (!layer || !D.celModeOf(layer)) return;
  pushHistory();
  const celRasters = new Set<RasterId>();
  for (const rasterId of Object.values(layer.cels)) if (rasterId) celRasters.add(rasterId);
  layer.cels = {};
  const stillReferenced = D.collectRasterIds(s.doc);
  for (const rasterId of celRasters) {
    if (!stillReferenced.has(rasterId)) s.rasters.delete(rasterId);
  }
  touch();
  toast(`Cels de “${layer.name}” removidos — o desenho base voltou a aparecer.`, "warn");
}

/* -------------------------------------------------------------- export */

export interface ResolvedExport {
  kind: ExportKind;
  scale: number;
  padding: number;
  columns: number;
  frameW: number;
  frameH: number;
  frameCount: number;
}

export function resolveExportCfg(): ResolvedExport {
  const cfg = s.exportCfg;
  const doc = s.doc;
  const scale = cfg.scale > 0 ? cfg.scale : 1;
  return {
    kind: cfg.kind,
    scale,
    padding: Math.max(0, Math.round(cfg.padding)),
    columns: Math.max(1, Math.round(cfg.columnsAuto ? autoColumns(doc.anim.duration) : cfg.columns)),
    frameW: Math.max(1, Math.round(doc.width * scale)),
    frameH: Math.max(1, Math.round(doc.height * scale)),
    frameCount: doc.anim.duration,
  };
}

export async function exportCurrentPng(): Promise<void> {
  try {
    const doc = s.doc;
    const canvas = renderFrameToCanvas(doc, s.rasters, s.frame, { scale: s.exportCfg.scale });
    const blob = await canvasToBlob(canvas);
    downloadBlob(blob, `${sanitizeBaseName(doc.name)}_frame_${String(s.frame).padStart(4, "0")}.png`);
    toast(`PNG do quadro ${s.frame} exportado (${canvas.width}×${canvas.height}, fundo transparente).`);
  } catch {
    toast("Não foi possível exportar o PNG.", "warn");
  }
}

export async function exportSheet(): Promise<void> {
  try {
    const doc = s.doc;
    const cfg = resolveExportCfg();
    const { canvas, layout } = renderSheetToCanvas(doc, s.rasters, {
      columns: cfg.columns,
      padding: cfg.padding,
      scale: cfg.scale,
    });
    const blob = await canvasToBlob(canvas);
    const base = sanitizeBaseName(doc.name);
    downloadBlob(blob, `${base}_sheet.png`);
    const meta = {
      format: "creativeflow2d-spritesheet",
      version: 1,
      image: `${base}_sheet.png`,
      sheet: { width: layout.sheetW, height: layout.sheetH, columns: layout.cols, rows: layout.rows, padding: layout.padding },
      frame: { width: layout.frameW, height: layout.frameH },
      animation: { fps: doc.anim.fps, frames: layout.placements.length, loop: doc.anim.loop },
      frames: layout.placements.map((pl) => ({ index: pl.frame, x: pl.x, y: pl.y, w: pl.w, h: pl.h })),
    };
    downloadText(JSON.stringify(meta, null, 2), `${base}_sheet.json`);
    toast(`Spritesheet ${layout.sheetW}×${layout.sheetH} exportada com ${layout.placements.length} quadros. Para Godot, use a grade e o JSON.`);
  } catch {
    toast("Não foi possível exportar a spritesheet.", "warn");
  }
}

export async function exportSequence(): Promise<void> {
  try {
    const doc = s.doc;
    const scale = resolveExportCfg().scale;
    const total = doc.anim.duration;
    const entries: { name: string; data: Uint8Array }[] = [];
    for (let f = 0; f < total; f++) {
      const canvas = renderFrameToCanvas(doc, s.rasters, f, { scale });
      const blob = await canvasToBlob(canvas);
      entries.push({ name: frameFileName(f, total), data: new Uint8Array(await blob.arrayBuffer()) });
    }
    const zip = buildZip(entries);
    downloadBlob(new Blob([zip], { type: "application/zip" }), `${sanitizeBaseName(doc.name)}_frames.zip`);
    toast(`Sequência com ${total} quadros PNG exportada (.zip).`);
  } catch {
    toast("Não foi possível exportar a sequência de quadros.", "warn");
  }
}

/**
 * Gera um pacote Godot 4.x (store-only ZIP sem compressão) contendo:
 * - `<base>_godot_sheet.png`: a spritesheet (mesmo canvas/layout de `exportSheet`).
 * - `<base>_godot.json`: meta no formato `creativeflow2d-spritesheet` (grade, retângulos, fps).
 * - `<base>_godot.gd`: GDScript de exemplo que carrega a textura, monta um `AnimatedSprite2D`
 *   com os retângulos do JSON e reproduz a animação no FPS informado.
 */
export async function exportGodotZip(): Promise<void> {
  try {
    const doc = s.doc;
    const cfg = resolveExportCfg();
    const { canvas, layout } = renderSheetToCanvas(doc, s.rasters, {
      columns: cfg.columns,
      padding: cfg.padding,
      scale: cfg.scale,
    });
    const base = sanitizeBaseName(doc.name);
    const pngName = `${base}_godot_sheet.png`;
    const jsonName = `${base}_godot.json`;
    const gdName = `${base}_godot.gd`;

    const pngBlob = await canvasToBlob(canvas);
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

    const meta = {
      format: "creativeflow2d-spritesheet",
      version: 1,
      image: pngName,
      sheet: {
        width: layout.sheetW,
        height: layout.sheetH,
        columns: layout.cols,
        rows: layout.rows,
        padding: layout.padding,
      },
      frame: { width: layout.frameW, height: layout.frameH },
      animation: { fps: doc.anim.fps, frames: layout.placements.length, loop: doc.anim.loop },
      frames: layout.placements.map((pl) => ({ index: pl.frame, x: pl.x, y: pl.y, w: pl.w, h: pl.h })),
    };
    const jsonText = JSON.stringify(meta, null, 2);
    const gdText = buildGodotScript(pngName, doc.anim.fps, doc.anim.loop, layout.placements);

    const entries = [
      { name: pngName, data: pngBytes },
      { name: jsonName, data: new TextEncoder().encode(jsonText) },
      { name: gdName, data: new TextEncoder().encode(gdText) },
    ];
    const zip = buildZip(entries);
    downloadBlob(new Blob([zip], { type: "application/zip" }), `${base}_godot.zip`);
    toast(`Pacote Godot exportado: ${pngName}, ${jsonName} e ${gdName} em .zip.`);
  } catch {
    toast("Não foi possível exportar o pacote Godot.", "warn");
  }
}

/** GDScript de exemplo (Godot 4.x) com placeholders para textura, fps, loop e retângulos. */
function buildGodotScript(
  texturePath: string,
  fps: number,
  loop: boolean,
  frames: { x: number; y: number; w: number; h: number }[],
): string {
  const rects = frames.map((f) => `Rect2(${f.x}, ${f.y}, ${f.w}, ${f.h})`).join(",\n\t\t\t");
  return `extends Node2D

@export var texture_path: String = "res://${texturePath}"
@export var fps: float = ${fps}
@export var loop: bool = ${loop}

func _ready() -> void:
\tvar sprite := $AnimatedSprite2D
\tvar texture := load(texture_path)
\tsprite.texture = texture

\tvar frames := SpriteFrames.new()
\tvar rects = [
\t\t${rects}
\t]
\tfor r in rects:
\t\tframes.add_frame(texture, r)

\tsprite.sprite_frames = frames
\tsprite.fps = fps
\tsprite.autoplay = loop
\tif loop:
\t\tsprite.play()
`;
}

