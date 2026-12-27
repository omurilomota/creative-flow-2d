/**
 * Application store: a tiny mutable store + useSyncExternalStore.
 * History uses whole-document snapshots with copy-on-write rasters:
 * a raster canvas is cloned before it is modified, so snapshots stay intact.
 */
import { useSyncExternalStore } from "react";
import type { AnimationClip, Bone, Doc, Easing, Key, Pose, RasterId, Rect } from "../model/types";
import { DEFAULT_EASING, EASINGS, isEasing, LIMITS, ZERO_POSE } from "../model/types";
import * as D from "../model/document";
import {
  defaultModeForStep,
  defaultToolForStep,
  type StepId,
  type ToolId,
} from "../model/flow";
import type { EditMode } from "../model/renderPlan";
import { buildLayerMatrices } from "../model/renderPlan";
import {
  assignShortcut,
  DEFAULT_SHORTCUTS,
  sanitizeShortcuts,
  type ShortcutAction,
  type ShortcutMap,
} from "../model/shortcuts";
import { apply, IDENTITY, invert, poseAtFrame, sampleTrack } from "../model/transform";
import { buildDemoDoc, type DemoVariant } from "../model/demo";
import {
  PROJECT_FORMAT,
  PROJECT_FORMAT_VERSION,
  ZIP_DOC_NAME,
  ZIP_RASTERS_DIR,
  ZIP_RASTERS_META,
  normalizeDoc,
  serializeDoc,
  type ProjectFile,
  type SavedRaster,
} from "../model/serialize";
import {
  autoColumns,
  buildZip,
  computeSheetLayout,
  frameFileName,
  readZipEntries,
  sanitizeBaseName,
  type SheetLayout,
} from "../model/exportPlan";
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
import blankTemplate from "../templates/blank.cflow.json";
import characterTemplate from "../templates/character.cflow.json";
import riggedCharacterTemplate from "../templates/rigged-character.cflow.json";

/** Templates prontos para carregar a partir de `src/templates/`. */
const TEMPLATES: Record<string, ProjectFile> = {
  blank: blankTemplate as ProjectFile,
  character: characterTemplate as ProjectFile,
  "rigged-character": riggedCharacterTemplate as ProjectFile,
};

export type ExportKind = "png" | "sheet" | "sequence" | "godot";

export interface ExportConfig {
  kind: ExportKind;
  scale: number;
  padding: number;
  columns: number;
  columnsAuto: boolean;
  /** Corta cada frame ao conteúdo não-transparente antes de montar a grade. */
  trim: boolean;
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
  /** Tolerância (0-255) do balde de tinta e da varinha mágica. Padrão: 5. */
  floodFillTolerance: number;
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
  dialog: "new" | "help" | "saveAs" | "shortcuts" | null;
  dismissedHints: string[];
  /** Tutorial guiado "Artista Supremo": 0 = não iniciado, 1-6 = passo ativo, 7 = concluído/pulado. */
  tutorialStep: number;
  tutorialEnabled: boolean;
  tutorialCompleted: boolean;
  /** Atalhos de teclado configuráveis (ação → token normalizado). */
  shortcuts: ShortcutMap;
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
    floodFillTolerance: 5,
    selection: null,
    activeLayerId: null,
    activeBoneId: null,
    view: { zoom: 1, panX: 0, panY: 0 },
    viewport: { w: 0, h: 0 },
    pendingFit: true,
    onion: false,
    timelineOpen: false,
    exportCfg: { kind: "sheet", scale: 1, padding: 8, columns: 6, columnsAuto: true, trim: false },
    toasts: [],
    dialog: null,
    dismissedHints: [],
    tutorialStep: 0,
    tutorialEnabled: false,
    tutorialCompleted: false,
    shortcuts: { ...DEFAULT_SHORTCUTS },
    past: [],
    future: [],
    rev: 0,
  };
}

async function restoreAutoSaveRasters(
  saved: { doc: Doc; rasters: Record<string, string> },
  doc: Doc,
  rasters: RasterMap,
): Promise<void> {
  for (const [id, url] of Object.entries(saved.rasters)) {
    if (!rasters.has(id)) continue;
    try {
      const img = await loadImageFromDataURL(url);
      const canvas = createCanvas(doc.width, doc.height);
      ctx2d(canvas).drawImage(img, 0, 0);
      rasters.set(id, canvas);
    } catch {
      // mantém o canvas vazio como placeholder
    }
  }
  touch();
}

function bootstrap(): AppState {
  const st = baseState();
  initTutorial(st);
  st.shortcuts = loadShortcuts();
  try {
    const saved = autoLoad();
    if (saved) {
      const doc = saved.doc;
      const rasters: RasterMap = new Map();
      for (const id of D.collectRasterIds(doc)) {
        rasters.set(id, createCanvas(doc.width, doc.height));
      }
      st.doc = doc;
      st.rasters = rasters;
      st.step = (doc.bones.length > 0 ? "anim" : doc.layers.length > 1 ? "layers" : "art") as StepId;
      st.mode = st.step === "anim" ? "anim" : "rest";
      st.tool = defaultToolForStep(st.step);
      st.timelineOpen = st.step === "anim" || st.step === "export";
      st.activeLayerId = topLayerId(doc);
      st.activeBoneId = doc.bones[0]?.id ?? null;
      st.frame = 0;
      // Recarrega os pixels dos rasters a partir dos dataURLs (assíncrono).
      void restoreAutoSaveRasters(saved, doc, rasters);
      toast("Projeto salvo encontrado — restaurando do autossave…");
      return st;
    }
    // Abre com documento vazio (apenas uma camada em branco). O usuário carrega
    // exemplos pelo menu "Exemplos" se quiser.
    const doc = D.createDoc({ name: "Sem título", width: 512, height: 512 });
    D.insertLayer(doc, D.newLayer("Camada 1"));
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
  scheduleAutoSave();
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
  scheduleAutoSave();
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

/* ----------------------------------------------------------- autossave */

export const AUTO_SAVE_KEY = "cflow_autosave";
const AUTO_SAVE_DELAY_MS = 2000;
let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

/** Agenda um autossave debounced. Só grava em mutações reais do projeto. */
export function scheduleAutoSave(): void {
  if (typeof window === "undefined") return;
  if (autoSaveTimer !== null) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = null;
    autoSave();
  }, AUTO_SAVE_DELAY_MS);
}

/** Grava o documento e os rasters (dataURL) no localStorage. */
export function autoSave(): void {
  if (typeof window === "undefined") return;
  try {
    const doc = s.doc;
    const rastersData: Record<string, string> = {};
    for (const id of D.collectRasterIds(doc)) {
      const canvas = s.rasters.get(id);
      if (!canvas) continue;
      rastersData[id] = canvas.toDataURL("image/png");
    }
    const payload = { doc, rasters: rastersData, savedAt: new Date().toISOString() };
    const text = JSON.stringify(payload);
    if (text.length > 4.5 * 1024 * 1024) {
      toast("Projeto grande para autossave (localStorage ~5 MB); pode não caber tudo.", "warn");
    }
    localStorage.setItem(AUTO_SAVE_KEY, text);
  } catch {
    // storage indisponível ou cota excedida: ignora silenciosamente
  }
}

/** Lê o projeto salvo no localStorage, se houver. Os rasters vêm como dataURLs. */
export function autoLoad(): { doc: Doc; rasters: Record<string, string> } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTO_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.doc) return null;
    const doc = normalizeDoc(parsed.doc);
    if (!doc) return null;
    const rasters: Record<string, string> = {};
    const saved = parsed.rasters;
    if (saved && typeof saved === "object") {
      for (const [id, url] of Object.entries(saved)) {
        if (typeof url === "string") rasters[id] = url;
      }
    }
    return { doc, rasters };
  } catch {
    return null;
  }
}

/** Limpa o autossave (ex.: novo projeto ou abertura de arquivo). */
export function clearAutoSave(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(AUTO_SAVE_KEY);
  } catch {
    // ignora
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
  scheduleAutoSave();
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

export function setFloodFillTolerance(v: number): void {
  s.floodFillTolerance = Math.max(0, Math.min(255, Math.round(v)));
  touch();
}

export function setColor(color: string): void {
  s.color = color;
  touch();
}

export function renameProject(name: string): void {
  s.doc.name = name.slice(0, 60);
  touch();
  scheduleAutoSave();
}

/* ------------------------------------------------ tutorial (Artista Supremo) */

export const TUTORIAL_STORAGE_KEY = "cflow_tutorial";

/** Passos do tutorial: 0 = não iniciado, 1-6 = passo ativo, 7 = concluído/pulado. */
export const TUTORIAL_MAX_STEP = 6;

/* ------------------------------------------------------------ atalhos */

export const SHORTCUTS_STORAGE_KEY = "cflow_shortcuts";

/** Lê os atalhos salvos (completa o que faltar com o padrão). */
export function loadShortcuts(): ShortcutMap {
  if (typeof localStorage === "undefined") return { ...DEFAULT_SHORTCUTS };
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHORTCUTS };
    return sanitizeShortcuts(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
}

function persistShortcuts(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(s.shortcuts));
  } catch {
    // sem espaço/armazenamento bloqueado: os atalhos valem só nesta sessão
  }
}

/** Redefine o atalho de uma ação (token vazio remove). Conflitos trocam de tecla. */
export function setShortcut(action: ShortcutAction, token: string): void {
  const next = assignShortcut(s.shortcuts, action, token);
  s.shortcuts = next;
  persistShortcuts();
  touch();
}

/** Restaura a tabela de atalhos padrão. */
export function resetShortcuts(): void {
  s.shortcuts = { ...DEFAULT_SHORTCUTS };
  persistShortcuts();
  touch();
  toast("Atalhos restaurados ao padrão.");
}

/** Atalho (token) de uma ação no estado atual. */
export function shortcutFor(action: ShortcutAction): string {
  return s.shortcuts[action] ?? "";
}

/** Preferência do tutorial persistida em localStorage. */
interface TutorialPref {
  step?: number;
  enabled?: boolean;
  completed?: boolean;
}

function readTutorialPref(): TutorialPref | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object") return null;
    return {
      step: typeof p.step === "number" ? p.step : undefined,
      enabled: typeof p.enabled === "boolean" ? p.enabled : undefined,
      completed: p.completed === true,
    };
  } catch {
    return null;
  }
}

function writeTutorialPref(step: number, enabled: boolean, completed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify({ step, enabled, completed }));
  } catch {
    // storage indisponível: ignora
  }
}

function persistTutorial(): void {
  writeTutorialPref(s.tutorialStep, s.tutorialEnabled, s.tutorialCompleted);
}

/**
 * Aplica a preferência persistida do tutorial ao estado inicial.
 * - Tutorial completado/pulado: nunca reaparece (enabled=false, passo 7).
 * - Sem preferência salva (primeira execução): inicia automaticamente no passo 1.
 * - Preferência com enabled definido: mantém ela (resume no passo salvo se ativado).
 */
function initTutorial(st: AppState): void {
  const pref = readTutorialPref();
  const completed = pref?.completed === true;
  const enabledDefined = pref !== null && typeof pref.enabled === "boolean";
  if (completed) {
    st.tutorialEnabled = false;
    st.tutorialCompleted = true;
    st.tutorialStep = 7;
  } else if (!enabledDefined) {
    st.tutorialEnabled = true;
    st.tutorialStep = 1;
    st.tutorialCompleted = false;
  } else {
    const enabled = pref?.enabled === true;
    const step = pref?.step;
    st.tutorialEnabled = enabled;
    st.tutorialCompleted = false;
    st.tutorialStep =
      enabled && typeof step === "number" && step >= 1 && step <= TUTORIAL_MAX_STEP ? step : enabled ? 1 : 0;
  }
  writeTutorialPref(st.tutorialStep, st.tutorialEnabled, st.tutorialCompleted);
}

/** Inicia (ou reabre) o tutorial: passo 1. */
export function startTutorial(): void {
  s.tutorialEnabled = true;
  s.tutorialCompleted = false;
  s.tutorialStep = 1;
  persistTutorial();
  touch();
}

/** Avança o tutorial um passo; no último passo, conclui. */
export function nextTutorialStep(): void {
  if (s.tutorialStep < 1) {
    startTutorial();
    return;
  }
  if (s.tutorialStep >= TUTORIAL_MAX_STEP) {
    completeTutorial();
    return;
  }
  s.tutorialStep += 1;
  persistTutorial();
  touch();
}

/** Conclui o tutorial: marca como concluído e esconde. */
export function completeTutorial(): void {
  s.tutorialEnabled = false;
  s.tutorialCompleted = true;
  s.tutorialStep = 7;
  persistTutorial();
  touch();
}

/** Pula o tutorial: equivale a concluir (não reaparece automaticamente). */
export function skipTutorial(): void {
  s.tutorialEnabled = false;
  s.tutorialCompleted = true;
  s.tutorialStep = 7;
  persistTutorial();
  touch();
}

/** Desativa as dicas do tutorial (não marca como concluído). */
export function disableTutorial(): void {
  s.tutorialEnabled = false;
  persistTutorial();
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
  clearAutoSave();
  const w = Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, Math.round(width)));
  const h = Math.min(LIMITS.maxSize, Math.max(LIMITS.minSize, Math.round(height)));
  const doc = D.createDoc({ name: name.trim() || "Sem título", width: w, height: h, fps: 12, duration: 24 });
  D.insertLayer(doc, D.newLayer("Camada 1"));
  resetForProject(doc, new Map(), "art", 0);
  toast(`Novo documento ${w}×${h}. Desenhe ou importe sua arte.`);
}

export function loadDemo(variant: DemoVariant): void {
  clearAutoSave();
  const doc = buildDemoDoc(variant);
  const rasters: RasterMap = new Map();
  paintDemoRasters(doc, rasters);
  const animated = variant === "rigged" || variant === "fight";
  resetForProject(doc, rasters, animated ? "anim" : "layers", animated ? (variant === "rigged" ? 6 : 0) : 0);
  toast(
    variant === "fight"
      ? "Lutador de jogo de luta carregado: pressione Reproduzir para ver idle, soco e chute."
      : variant === "rigged"
        ? "Exemplo carregado: pressione Reproduzir na linha do tempo."
        : "Peças soltas em uma única camada: use a Seleção (S) para separar cada parte.",
  );
}

/** Carrega um template salvo em `src/templates/<name>.cflow.json` e o torna o documento atual. */
export async function loadTemplate(name: string): Promise<void> {
  clearAutoSave();
  const raw = TEMPLATES[name];
  if (!raw || raw.format !== PROJECT_FORMAT) {
    toast(`Template não encontrado: ${name}`, "warn");
    return;
  }
  const doc = normalizeDoc(raw.doc);
  if (!doc) {
    toast("Template inválido: não foi possível ler o documento.", "warn");
    return;
  }
  const rasters: RasterMap = new Map();
  for (const id of D.collectRasterIds(doc)) {
    if (!rasters.has(id)) rasters.set(id, createCanvas(doc.width, doc.height));
  }
  const startStep: StepId =
    doc.bones.length > 0 ? "anim" : doc.anim.tracks.length > 0 ? "anim" : doc.layers.length > 1 ? "layers" : "art";
  resetForProject(doc, rasters, startStep, 0);
  toast(`Template “${doc.name}” carregado: ${doc.layers.length} camadas, ${doc.bones.length} ossos.`);
}

/** Coleta os rasters do documento atual no formato `SavedRaster` (PNG como dataURL). */
function gatherProjectRasters(): Record<RasterId, SavedRaster> {
  const doc = s.doc;
  const out: Record<RasterId, SavedRaster> = {};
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
  return out;
}

/** Informação resumida de um raster do mapa de rasters. */
export interface RasterInfo {
  id: RasterId;
  width: number;
  height: number;
  /** True quando o raster é referenciado por alguma camada/cel do documento. */
  referenced: boolean;
}

/** Lista todos os rasters carregados no documento atual. */
export function getRastersInfo(): RasterInfo[] {
  const doc = s.doc;
  const referenced = D.collectRasterIds(doc);
  const out: RasterInfo[] = [];
  for (const [id, canvas] of s.rasters) {
    out.push({ id, width: canvas.width, height: canvas.height, referenced: referenced.has(id) });
  }
  return out;
}

/** Formatos suportados por "Salvar como". */
export type SaveFormat = "json" | "zip";

/** Monta o ProjectFile do documento atual (documento + rasters PNG em dataURL). */
function buildProjectFile(): ProjectFile {
  return {
    format: PROJECT_FORMAT,
    formatVersion: PROJECT_FORMAT_VERSION,
    savedAt: new Date().toISOString(),
    doc: s.doc,
    rasters: gatherProjectRasters(),
  };
}

/** Baixa o projeto como JSON legível (`.cflow.json`). */
function downloadProjectJson(filename: string): void {
  downloadText(JSON.stringify(buildProjectFile()), filename, "application/json");
}

/** Baixa o projeto como pacote compactado (`.cflow.zip`): `doc.json` + `rasters/*.png`. */
async function downloadProjectZip(filename: string): Promise<void> {
  const doc = s.doc;
  const rasters = gatherProjectRasters();
  const bundles: Record<RasterId, { x: number; y: number; w: number; h: number; data: Uint8Array }> = {};
  for (const [id, saved] of Object.entries(rasters)) {
    const canvas = s.rasters.get(id);
    if (!canvas) continue;
    const cropped = cropCanvas(canvas, { x: saved.x, y: saved.y, w: saved.w, h: saved.h });
    const blob = await canvasToBlob(cropped);
    bundles[id] = { x: saved.x, y: saved.y, w: saved.w, h: saved.h, data: new Uint8Array(await blob.arrayBuffer()) };
  }
  const meta = Object.fromEntries(
    Object.entries(bundles).map(([id, b]) => [id, { x: b.x, y: b.y, w: b.w, h: b.h }]),
  );
  const entries = [
    { name: ZIP_DOC_NAME, data: new TextEncoder().encode(serializeDoc(doc)) },
    { name: ZIP_RASTERS_META, data: new TextEncoder().encode(JSON.stringify(meta)) },
    ...Object.entries(bundles).map(([id, b]) => ({ name: `${ZIP_RASTERS_DIR}/${id}.png`, data: b.data })),
  ];
  const zip = buildZip(entries);
  downloadBlob(new Blob([zip], { type: "application/zip" }), filename);
}

/** Remove extensões conhecidas (.cflow.json / .json / .cflow.zip / .zip) do nome digitado. */
export function stripProjectExtension(name: string): string {
  return name.trim().replace(/\.(?:cflow\.)?(?:json|zip)$/i, "").trim();
}

/** Nome de arquivo final para um nome digitado + formato escolhido. */
export function projectFileName(name: string, format: SaveFormat): string {
  const base = sanitizeBaseName(stripProjectExtension(name) || s.doc.name);
  return format === "zip" ? `${base}.cflow.zip` : `${base}.cflow.json`;
}

export async function saveProject(): Promise<void> {
  try {
    downloadProjectJson(projectFileName(s.doc.name, "json"));
    toast("Projeto salvo no seu computador (.cflow.json).");
  } catch {
    toast("Não foi possível salvar o projeto.", "warn");
  }
}

/**
 * "Salvar como": grava o projeto com o nome e o formato escolhidos
 * (`.cflow.json` legível ou `.cflow.zip` compactado com os PNGs).
 * O documento passa a se chamar `filename` (sem a extensão), então o
 * Ctrl+S seguinte já usa o novo nome. Retorna `true` quando salvou.
 */
export async function saveProjectAs(filename: string, format: SaveFormat = "json"): Promise<boolean> {
  try {
    const clean = stripProjectExtension(filename);
    const base = sanitizeBaseName(clean || s.doc.name);
    if (base !== sanitizeBaseName(s.doc.name)) {
      pushHistory();
      D.renameDoc(s.doc, clean || s.doc.name);
      reconcile();
      touch();
    }
    const finalName = format === "zip" ? `${base}.cflow.zip` : `${base}.cflow.json`;
    if (format === "zip") await downloadProjectZip(finalName);
    else downloadProjectJson(finalName);
    scheduleAutoSave();
    toast(
      format === "zip"
        ? `Projeto salvo como “${finalName}” (compactado).`
        : `Projeto salvo como “${finalName}”.`,
    );
    return true;
  } catch {
    toast("Não foi possível salvar o projeto como…", "warn");
    return false;
  }
}

/** Salva o projeto atual como pacote compactado `.cflow.zip`:
 *  `doc.json` (documento sem rasters) + `rasters/<id>.png` (PNG binário) + `rasters.json` (meta de colocação). */
export async function saveProjectCompressed(): Promise<void> {
  try {
    await downloadProjectZip(projectFileName(s.doc.name, "zip"));
    toast("Projeto salvo compactado (.cflow.zip).");
  } catch {
    toast("Não foi possível salvar o projeto compactado.", "warn");
  }
}

/** Salva o documento atual como template `.cflow.json` (nome com sugestão de template). */
export async function saveAsTemplate(): Promise<void> {
  try {
    downloadText(
      JSON.stringify(buildProjectFile()),
      `template_${sanitizeBaseName(s.doc.name)}.cflow.json`,
      "application/json",
    );
    toast("Documento salvo como template (.cflow.json).");
  } catch {
    toast("Não foi possível salvar o template.", "warn");
  }
}

export async function openProjectFile(file: File): Promise<void> {
  try {
    clearAutoSave();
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

/** Abre um projeto compactado `.cflow.zip`: extrai `doc.json` e os PNGs de `rasters/`
 *  (usando `rasters.json` para a colocação x/y) e reconstrói o estado. */
export async function openProjectZip(file: File): Promise<void> {
  try {
    clearAutoSave();
    const buffer = await file.arrayBuffer();
    const entries = readZipEntries(buffer);
    const docEntry = entries.get(ZIP_DOC_NAME);
    if (!docEntry) throw new Error("ZIP não contém doc.json.");
    const raw = JSON.parse(new TextDecoder().decode(docEntry)) as Partial<ProjectFile>;
    if (!raw || raw.format !== PROJECT_FORMAT) {
      toast("Este arquivo não é um projeto do Creative Flow 2D.", "warn");
      return;
    }
    const doc = normalizeDoc(raw.doc);
    if (!doc) {
      toast("Projeto inválido: não foi possível ler o documento.", "warn");
      return;
    }
    // Meta de colocação (x, y, w, h) de cada raster, quando disponível.
    let rasterMeta: Record<RasterId, { x: number; y: number; w: number; h: number }> = {};
    const metaEntry = entries.get(ZIP_RASTERS_META);
    if (metaEntry) {
      try {
        rasterMeta = JSON.parse(new TextDecoder().decode(metaEntry));
      } catch {
        // meta inválida: usa origem (0, 0)
      }
    }
    const rasters: RasterMap = new Map();
    const rasterIds = D.collectRasterIds(doc);
    await Promise.all(
      [...rasterIds].map(async (id) => {
        const canvas = createCanvas(doc.width, doc.height);
        const entry = entries.get(`${ZIP_RASTERS_DIR}/${id}.png`);
        if (entry) {
          // `entry` é um Uint8Array (ArrayBufferView): o construtor File aceita em tempo de execução;
          // o cast satisfaz o TS, que enxerga o buffer como ArrayBufferLike.
          const img = await loadImageFile(new File([entry as unknown as Blob], `${id}.png`, { type: "image/png" }));
          const m = rasterMeta[id];
          ctx2d(canvas).drawImage(img, m?.x ?? 0, m?.y ?? 0);
        }
        rasters.set(id, canvas);
      }),
    );
    const startStep: StepId = doc.bones.length > 0 ? "anim" : doc.anim.tracks.length > 0 ? "anim" : doc.layers.length > 1 ? "layers" : "art";
    resetForProject(doc, rasters, startStep, 0);
    toast(`Projeto “${doc.name}” aberto: ${doc.layers.length} camadas, ${doc.bones.length} ossos.`);
  } catch {
    toast("Não foi possível abrir o arquivo ZIP do projeto.", "warn");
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
  scheduleAutoSave();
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
  scheduleAutoSave();
  toast(`Camada “${layer.name}” excluída — Ctrl+Z para desfazer.`);
}

export function renameLayer(id: string, name: string): void {
  D.renameLayer(s.doc, id, name);
  touch();
  scheduleAutoSave();
}

export function toggleLayerVisible(id: string): void {
  const layer = D.findLayer(s.doc, id);
  if (!layer) return;
  pushHistory();
  layer.visible = !layer.visible;
  touch();
  scheduleAutoSave();
}

export function toggleLayerLocked(id: string): void {
  const layer = D.findLayer(s.doc, id);
  if (!layer) return;
  pushHistory();
  layer.locked = !layer.locked;
  touch();
  scheduleAutoSave();
}

export function moveLayerBy(id: string, dir: 1 | -1): void {
  const i = D.layerIndex(s.doc, id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= s.doc.layers.length) return;
  pushHistory();
  D.moveLayer(s.doc, id, dir);
  touch();
  scheduleAutoSave();
}

export function setLayerPart(layerId: string, isPart: boolean): void {
  const layer = D.findLayer(s.doc, layerId);
  if (!layer || layer.isPart === isPart) return;
  pushHistory();
  D.markPart(s.doc, layerId, isPart);
  touch();
  scheduleAutoSave();
  toast(isPart ? `“${layer.name}” marcada como parte.` : `“${layer.name}” não é mais uma parte.`);
}

export function bindToBone(layerId: string, boneId: string | null): void {
  const layer = D.findLayer(s.doc, layerId);
  if (!layer || layer.boneId === boneId) return;
  pushHistory();
  D.bindLayer(s.doc, layerId, boneId);
  touch();
  scheduleAutoSave();
  const bone = D.findBone(s.doc, boneId);
  toast(bone ? `“${layer.name}” agora segue o osso “${bone.name}”.` : `“${layer.name}” não segue mais nenhum osso.`);
}

export function clearLayerPivot(layerId: string): void {
  const layer = D.findLayer(s.doc, layerId);
  if (!layer || !layer.pivot) return;
  pushHistory();
  D.setLayerPivot(s.doc, layerId, null);
  touch();
  scheduleAutoSave();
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
  scheduleAutoSave();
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
  scheduleAutoSave();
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
    scheduleAutoSave();
    if (img.naturalWidth > doc.width || img.naturalHeight > doc.height) {
      toast(`PNG importado como “${layer.name}”. A imagem é maior que o documento e foi cortada nas bordas.`, "warn");
    } else {
      toast(`PNG importado como camada “${layer.name}”.`);
    }
  } catch {
    toast("Não foi possível abrir este arquivo como imagem.", "warn");
  }
}

/**
 * Importa uma PNG a partir de um data URL, cria um raster e uma nova camada.
 * Usado pela API REST (não depende de `File` do navegador).
 */
export interface ImportedImage {
  rasterId: string;
  layerId: string;
  layerName: string;
}

export async function importImageFromDataUrl(dataUrl: string, name?: string): Promise<ImportedImage> {
  const img = await loadImageFromDataURL(dataUrl);
  const doc = s.doc;
  pushHistory();
  const canvas = createCanvas(doc.width, doc.height);
  ctx2d(canvas).drawImage(img, Math.round((doc.width - img.naturalWidth) / 2), Math.round((doc.height - img.naturalHeight) / 2));
  const rasterId = D.uid("img");
  s.rasters.set(rasterId, canvas);
  const base = (name || "Imagem").replace(/\.[^.]+$/, "").slice(0, 40) || "Imagem";
  const layer = D.newLayer(D.uniqueLayerName(doc, base), { image: rasterId });
  const at = s.activeLayerId ? D.layerIndex(doc, s.activeLayerId) + 1 : doc.layers.length;
  D.insertLayer(doc, layer, at);
  s.activeLayerId = layer.id;
  touch();
  scheduleAutoSave();
  return { rasterId, layerId: layer.id, layerName: layer.name };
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
  scheduleAutoSave();
  toast(`Documento redimensionado para ${w}×${h} (arte ancorada no canto superior esquerdo).`);
}

/* ------------------------------------------------------- mover / girar camada */

/**
 * Move o desenho da camada no quadro atual por (dx, dy) em pixels do documento.
 * Recria o raster da camada (imagem base ou cel do quadro) deslocado.
 */
export function moveLayer(layerId: string, dx: number, dy: number): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, layerId);
  if (!layer) return;
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  if (!layer.visible) {
    toast(`A camada “${layer.name}” está oculta.`, "warn");
    return;
  }
  const active = D.activeRasterOf(layer, st.frame);
  const src = active.rasterId ? st.rasters.get(active.rasterId) : undefined;
  if (!active.rasterId || !src) {
    toast("A camada selecionada não tem desenho neste quadro.", "warn");
    return;
  }
  const ix = Math.round(dx);
  const iy = Math.round(dy);
  if (ix === 0 && iy === 0) return;
  pushHistory();
  const clone = cloneCanvas(src);
  const work = createCanvas(doc.width, doc.height);
  ctx2d(work).drawImage(clone, ix, iy);
  s.rasters.set(active.rasterId, work);
  touch();
  scheduleAutoSave();
  toast(`Camada “${layer.name}” movida (${ix}, ${iy}) — Ctrl+Z para desfazer.`);
}

/**
 * Rotaciona o desenho da camada no quadro atual em torno do seu pivô (ou do
 * centro do documento quando a camada não tem pivô definido).
 * `angleDeg` é o ângulo em graus (positivo = anti-horário).
 */
export function rotateLayer(layerId: string, angleDeg: number): void {
  const st = getState();
  const doc = st.doc;
  const layer = D.findLayer(doc, layerId);
  if (!layer) return;
  if (layer.locked) {
    toast(`A camada “${layer.name}” está bloqueada.`, "warn");
    return;
  }
  if (!layer.visible) {
    toast(`A camada “${layer.name}” está oculta.`, "warn");
    return;
  }
  const active = D.activeRasterOf(layer, st.frame);
  const src = active.rasterId ? st.rasters.get(active.rasterId) : undefined;
  if (!active.rasterId || !src) {
    toast("A camada selecionada não tem desenho neste quadro.", "warn");
    return;
  }
  const deg = Math.round(angleDeg);
  if (deg === 0) return;
  const rad = (deg * Math.PI) / 180;
  // Ponto de rotação em espaço do documento: pivô da camada (transformado pela
  // matriz de osso, se houver) ou centro do documento como fallback.
  const matrix = buildLayerMatrices(doc, st.frame, st.mode).get(layer.id) ?? IDENTITY;
  const center = layer.pivot ? apply(matrix, layer.pivot) : { x: doc.width / 2, y: doc.height / 2 };
  pushHistory();
  const clone = cloneCanvas(src);
  const work = createCanvas(doc.width, doc.height);
  const ctx = ctx2d(work);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.translate(center.x, center.y);
  ctx.rotate(rad);
  ctx.translate(-center.x, -center.y);
  ctx.drawImage(clone, 0, 0);
  ctx.restore();
  s.rasters.set(active.rasterId, work);
  touch();
  scheduleAutoSave();
  toast(`Camada “${layer.name}” rotacionada ${deg}° — Ctrl+Z para desfazer.`);
}

/* --------------------------------------------------------------- bones */

export function deleteBone(boneId: string): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone) return;
  pushHistory();
  D.removeBone(s.doc, boneId);
  reconcile();
  touch();
  scheduleAutoSave();
  toast(`Osso “${bone.name}” removido. Filhos foram reconectados ao osso pai.`);
}

export function reparentBone(boneId: string, parentId: string | null): void {
  pushHistory();
  if (D.reparentBone(s.doc, boneId, parentId)) {
    touch();
    scheduleAutoSave();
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
  scheduleAutoSave();
}

export function setBoneLength(boneId: string, length: number): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone || !Number.isFinite(length)) return;
  pushHistory();
  bone.length = Math.max(4, Math.min(LIMITS.maxSize, length));
  touch();
  scheduleAutoSave();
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
  scheduleAutoSave();
  toast(`Osso “${bone.name}” criado no pivô e vinculado a “${layer.name}”. Aponte-o na direção da parte.`);
}

/** Change the rest angle (document-space degrees) of a bone. */
export function setBoneRestAngleDeg(boneId: string, deg: number): void {
  const bone = D.findBone(s.doc, boneId);
  if (!bone || !Number.isFinite(deg)) return;
  pushHistory();
  D.setBoneRestRotation(s.doc, boneId, (deg * Math.PI) / 180);
  touch();
  scheduleAutoSave();
}

/** Move the rest origin of the layer's bone onto its pivot. */
export function reanchorBoneToPivot(layerId: string): void {
  const layer = D.findLayer(s.doc, layerId);
  const bone = D.findBone(s.doc, layer?.boneId);
  if (!layer || !layer.pivot || !bone) return;
  pushHistory();
  D.setBoneRestOrigin(s.doc, bone.id, layer.pivot);
  touch();
  scheduleAutoSave();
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
  scheduleAutoSave();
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
  scheduleAutoSave();
}

/* ------------------------------------------------------- clipes de ação */

/** Clipes do documento atual (já ordenados por quadro inicial). */
export function clips(): readonly AnimationClip[] {
  return s.doc.anim.clips;
}

/** Clipe que contém o quadro atual, se houver. */
export function clipAtFrame(frame = s.frame): AnimationClip | undefined {
  return D.getClipAtFrame(s.doc, frame);
}

/** Nome livre para um clipe novo ("Clipe 1", "Clipe 2"…). */
function nextClipName(): string {
  const used = new Set(s.doc.anim.clips.map((c) => c.name));
  for (let i = 1; i < 1000; i++) {
    const name = `Clipe ${i}`;
    if (!used.has(name)) return name;
  }
  return `Clipe ${Date.now()}`;
}

/**
 * Cria um clipe a partir do quadro atual (8 quadros por padrão), sem passar do
 * fim da animação. Devolve o clipe criado.
 */
export function addClipHere(name = nextClipName(), length = 8): AnimationClip | null {
  const last = s.doc.anim.duration - 1;
  const start = Math.max(0, Math.min(last, s.frame));
  const end = Math.max(start, Math.min(last, start + Math.max(0, Math.round(length)) - 1));
  pushHistory();
  let created: AnimationClip | null = null;
  try {
    created = D.addClip(s.doc, { name, startFrame: start, endFrame: end, loop: false });
  } catch {
    toast("Não foi possível criar o clipe.", "warn");
    s.past.pop();
    return null;
  }
  touch();
  scheduleAutoSave();
  toast(`Clipe “${created.name}” criado (quadros ${created.startFrame}–${created.endFrame}).`);
  return created;
}

/** Remove o clipe no índice informado (na ordem da linha do tempo). */
export function removeClipAt(index: number): void {
  const clip = D.getClip(s.doc, index);
  if (!clip) return;
  pushHistory();
  D.removeClip(s.doc, index);
  touch();
  scheduleAutoSave();
  toast(`Clipe “${clip.name}” removido.`);
}

/** Renomeia o clipe no índice (mantém o quadro inicial/final). */
export function renameClipAt(index: number, name: string): void {
  const clip = D.getClip(s.doc, index);
  if (!clip) return;
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!clean || clean === clip.name) return;
  pushHistory();
  clip.name = clean;
  touch();
  scheduleAutoSave();
}

/** Vai para o primeiro quadro do clipe e seleciona o boneco no quadro dele. */
export function goToClip(index: number): void {
  const clip = D.getClip(s.doc, index);
  if (!clip) return;
  stopPlayback();
  setFrame(clip.startFrame);
}

/** Próximo clipe (cicla) — usado pelos controles do painel de animação. */
export function nextClip(): void {
  const list = s.doc.anim.clips;
  if (list.length === 0) return;
  const current = list.findIndex((c) => s.frame >= c.startFrame && s.frame <= c.endFrame);
  const next = (current + 1) % list.length;
  goToClip(next < 0 ? 0 : next);
}

/** Clipe anterior (cicla). */
export function prevClip(): void {
  const list = s.doc.anim.clips;
  if (list.length === 0) return;
  const current = list.findIndex((c) => s.frame >= c.startFrame && s.frame <= c.endFrame);
  const prev = current <= 0 ? list.length - 1 : current - 1;
  goToClip(prev);
}

export function setLoop(v: boolean): void {
  if (s.doc.anim.loop === v) return;
  pushHistory();
  D.setAnimSettings(s.doc, { loop: v });
  touch();
  scheduleAutoSave();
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

/** Easing da chave já existente neste osso/quadro (ou o padrão). */
function currentKeyEasing(boneId: string): Easing {
  const track = s.doc.anim.tracks.find((t) => t.boneId === boneId);
  const key = D.getKeyAt(track, s.frame);
  return key?.easing ?? DEFAULT_EASING;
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
  // Mantém o easing da chave já existente neste quadro (padrão: linear).
  D.upsertKey(s.doc, boneId, s.frame, pose, currentKeyEasing(boneId));
  touch();
  scheduleAutoSave();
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
  D.upsertKey(s.doc, boneId, s.frame, pose, currentKeyEasing(boneId));
  touch();
  scheduleAutoSave();
  toast(existed ? `Pose regravada no quadro ${s.frame}.` : `Pose gravada no quadro ${s.frame}.`);
}

/** Define o easing da chave deste osso/quadro (cria a chave com a pose amostrada se ainda não houver uma). */
export function setKeyEasing(boneId: string, frame: number, easing: string): void {
  if (!isEasing(easing)) return;
  const doc = s.doc;
  const f = D.clampFrame(frame, doc);
  const track = D.getTrack(doc, boneId, false);
  const existing = track ? D.getKeyAt(track, f) : undefined;
  if (existing) {
    if (existing.easing === easing) return;
    existing.easing = easing;
    touch();
    scheduleAutoSave();
    return;
  }
  pushHistory();
  D.upsertKey(doc, boneId, f, poseAtFrame(doc, boneId, f), easing);
  touch();
  scheduleAutoSave();
}

export function removeKeyAtFrame(boneId: string, frame = s.frame): void {
  pushHistory();
  if (D.removeKeyAt(s.doc, boneId, frame)) {
    touch();
    scheduleAutoSave();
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
  D.upsertKey(s.doc, boneId, f, pose, D.getKeyAt(track, f)?.easing ?? DEFAULT_EASING);
  s.frame = f;
  s.activeBoneId = boneId;
  s.mode = "anim";
  touch();
  scheduleAutoSave();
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
  scheduleAutoSave();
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
  scheduleAutoSave();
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
  scheduleAutoSave();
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

export interface TrimmedFrame {
  frame: number;
  bounds: Rect | null;
  canvas: HTMLCanvasElement;
}

/** Renderiza cada quadro e o corta ao bounding box dos pixels não-transparentes. */
export function trimSheetFrames(doc: Doc, rasters: RasterMap, scale: number): TrimmedFrame[] {
  const total = Math.max(1, Math.floor(doc.anim.duration));
  const out: TrimmedFrame[] = [];
  for (let f = 0; f < total; f++) {
    const full = renderFrameToCanvas(doc, rasters, f, { scale });
    const bounds = rasterBounds(full);
    const cropped = bounds ? cropCanvas(full, bounds) : createCanvas(1, 1);
    out.push({ frame: f, bounds, canvas: cropped });
  }
  return out;
}

/** Monta a spritesheet a partir dos quadros cortados, numa grade uniforme (maior bounds de todos os quadros). */
export function renderTrimmedSheet(
  doc: Doc,
  rasters: RasterMap,
  opts: { columns: number; padding: number; scale: number },
): { canvas: HTMLCanvasElement; layout: SheetLayout; frames: TrimmedFrame[] } {
  const frames = trimSheetFrames(doc, rasters, opts.scale);
  let frameW = 1;
  let frameH = 1;
  for (const fr of frames) {
    if (fr.bounds) {
      frameW = Math.max(frameW, fr.bounds.w);
      frameH = Math.max(frameH, fr.bounds.h);
    }
  }
  frameW = Math.max(1, Math.round(frameW));
  frameH = Math.max(1, Math.round(frameH));
  const layout = computeSheetLayout({ frameCount: frames.length, frameW, frameH, columns: opts.columns, padding: opts.padding });
  const canvas = createCanvas(layout.sheetW, layout.sheetH);
  const ctx = ctx2d(canvas);
  ctx.imageSmoothingEnabled = opts.scale < 1;
  for (const pl of layout.placements) {
    const entry = frames[pl.frame];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(pl.x, pl.y, pl.w, pl.h);
    ctx.clip();
    ctx.drawImage(entry.canvas, pl.x, pl.y); // alinhado ao topo-esquerda da célula
    ctx.restore();
  }
  return { canvas, layout, frames };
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
    let canvas: HTMLCanvasElement;
    let layout: SheetLayout;
    let frameSizes: { w: number; h: number }[];
    if (s.exportCfg.trim && (cfg.kind === "sheet" || cfg.kind === "godot")) {
      const trimmed = renderTrimmedSheet(doc, s.rasters, {
        columns: cfg.columns,
        padding: cfg.padding,
        scale: cfg.scale,
      });
      canvas = trimmed.canvas;
      layout = trimmed.layout;
      frameSizes = trimmed.frames.map((fr) => ({ w: fr.bounds?.w ?? 1, h: fr.bounds?.h ?? 1 }));
    } else {
      const rendered = renderSheetToCanvas(doc, s.rasters, {
        columns: cfg.columns,
        padding: cfg.padding,
        scale: cfg.scale,
      });
      canvas = rendered.canvas;
      layout = rendered.layout;
      frameSizes = layout.placements.map((pl) => ({ w: pl.w, h: pl.h }));
    }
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
      frames: layout.placements.map((pl, i) => ({ index: pl.frame, x: pl.x, y: pl.y, w: frameSizes[i].w, h: frameSizes[i].h })),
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
 * - `<base>_godot.gd`: GDScript de exemplo que carrega a textura, monta um `Sprite2D`
 *   e anima a propriedade `region` com os retângulos do JSON, reproduzindo a animação
 *   no FPS e loop informados. Compatível com a API oficial do Godot 4.x.
 */
/**
 * Constrói o pacote Godot (ZIP sem compressão) e devolve os bytes.
 * Sem download e sem toast: adequado para uso por uma API REST externa.
 */
export async function exportGodotZipData(): Promise<Uint8Array | null> {
  try {
    const doc = s.doc;
    const cfg = resolveExportCfg();
    let canvas: HTMLCanvasElement;
    let layout: SheetLayout;
    let frameSizes: { w: number; h: number }[];
    if (s.exportCfg.trim && (cfg.kind === "sheet" || cfg.kind === "godot")) {
      const trimmed = renderTrimmedSheet(doc, s.rasters, {
        columns: cfg.columns,
        padding: cfg.padding,
        scale: cfg.scale,
      });
      canvas = trimmed.canvas;
      layout = trimmed.layout;
      frameSizes = trimmed.frames.map((fr) => ({ w: fr.bounds?.w ?? 1, h: fr.bounds?.h ?? 1 }));
    } else {
      const rendered = renderSheetToCanvas(doc, s.rasters, {
        columns: cfg.columns,
        padding: cfg.padding,
        scale: cfg.scale,
      });
      canvas = rendered.canvas;
      layout = rendered.layout;
      frameSizes = layout.placements.map((pl) => ({ w: pl.w, h: pl.h }));
    }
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
      frames: layout.placements.map((pl, i) => ({ index: pl.frame, x: pl.x, y: pl.y, w: frameSizes[i].w, h: frameSizes[i].h })),
    };
    const jsonText = JSON.stringify(meta, null, 2);
    const gdText = buildGodotScript(pngName, doc.anim.fps, doc.anim.loop, layout.placements);

    const entries = [
      { name: pngName, data: pngBytes },
      { name: jsonName, data: new TextEncoder().encode(jsonText) },
      { name: gdName, data: new TextEncoder().encode(gdText) },
    ];
    return buildZip(entries);
  } catch {
    return null;
  }
}

export async function exportGodotZip(): Promise<void> {
  try {
    const zip = await exportGodotZipData();
    if (!zip) throw new Error("Não foi possível gerar o pacote Godot.");
    const base = sanitizeBaseName(s.doc.name);
    downloadBlob(new Blob([zip as any], { type: "application/zip" }), `${base}_godot.zip`);
    toast(`Pacote Godot exportado: ${base}_godot.zip.`);
  } catch {
    toast("Não foi possível exportar o pacote Godot.", "warn");
  }
}

/** GDScript de exemplo (Godot 4.x) compatível: Sprite2D + animação de `region` com os retângulos do JSON. */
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

@onready var sprite = $Sprite2D

var frames_data: Array[Rect2] = [
\t\t${rects}
]
var current: int = 0
var timer: float = 0.0
var playing: bool = ${loop}

func _ready() -> void:
\tvar texture = load(texture_path)
\tsprite.texture = texture
\tsprite.region_enabled = true
\tif frames_data.size() > 0 and playing:
\t\t_apply_frame()

func _process(delta: float) -> void:
\tif frames_data.is_empty() or not playing: return
\ttimer += delta
\tvar frame_time = 1.0 / fps
\twhile timer >= frame_time:
\t\ttimer -= frame_time
\t\tcurrent += 1
\t\tif current >= frames_data.size():
\t\t\tif loop:
\t\t\t\tcurrent = 0
\t\t\telse:
\t\t\t\tcurrent = frames_data.size() - 1
\t\t\t\tplaying = false
\t\t\t\tbreak
\t\t_apply_frame()

func _apply_frame() -> void:
\tif frames_data.is_empty(): return
\tsprite.region_rect = frames_data[current]
`;
}

/* ================================================================ MCP */
/* Funções expostas para o servidor MCP (src/mcp/server.ts).
 *
 * Recebem e devolvem apenas dados puros (JSON). Nunca baixam arquivos, não
 * usam `toast` nem `download*` (só fazem sentido no navegador) e são seguras
 * de chamar fora do DOM (ex.: `scheduleAutoSave` e `clearAutoSave` são no-ops
 * sem `window`). As operações que mutam o estado empurram histórico e tocam a
 * store para que a UI reaja. */

export interface McpLayerSummary {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  isPart: boolean;
  boneId: string | null;
  pivot: { x: number; y: number } | null;
  image: RasterId | null;
  celCount: number;
}

export interface McpBoneSummary {
  id: string;
  name: string;
  parentId: string | null;
  x: number;
  y: number;
  rotation: number;
  length: number;
}

export interface McpDocState {
  ok: true;
  name: string;
  width: number;
  height: number;
  version: number;
  layers: McpLayerSummary[];
  bones: McpBoneSummary[];
  frame: number;
  fps: number;
  duration: number;
  loop: boolean;
  mode: EditMode;
  step: StepId;
  playing: boolean;
  activeLayerId: string | null;
  activeBoneId: string | null;
  animatedFrames: number[];
  trackCount: number;
  keyCount: number;
  rasterCount: number;
}

/** Estado atual do documento, estruturado para consumo por agentes de IA. */
export function mcpGetDocumentState(): McpDocState {
  const st = getState();
  const doc = s.doc;
  const layers: McpLayerSummary[] = doc.layers.map((l) => ({
    id: l.id,
    name: l.name,
    visible: l.visible,
    locked: l.locked,
    isPart: l.isPart,
    boneId: l.boneId,
    pivot: l.pivot ? { x: l.pivot.x, y: l.pivot.y } : null,
    image: l.image,
    celCount: Object.keys(l.cels).length,
  }));
  const bones: McpBoneSummary[] = doc.bones.map((b) => ({
    id: b.id,
    name: b.name,
    parentId: b.parentId,
    x: b.x,
    y: b.y,
    rotation: b.rotation,
    length: b.length,
  }));
  const keyCount = doc.anim.tracks.reduce((a, t) => a + t.keys.length, 0);
  return {
    ok: true,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    version: doc.version,
    layers,
    bones,
    frame: st.frame,
    fps: doc.anim.fps,
    duration: doc.anim.duration,
    loop: doc.anim.loop,
    mode: st.mode,
    step: st.step,
    playing: st.playing,
    activeLayerId: st.activeLayerId,
    activeBoneId: st.activeBoneId,
    animatedFrames: D.animatedFrames(doc),
    trackCount: doc.anim.tracks.length,
    keyCount,
    rasterCount: st.rasters.size,
  };
}

export interface McpCreateLayerResult {
  ok: true;
  id: string;
  name: string;
  index: number;
}

/** Cria uma nova camada com o nome informado (retorna id, nome e índice). */
export function mcpCreateLayer(name: string): McpCreateLayerResult {
  const clean = (name || "").trim();
  if (!clean) throw new Error("O nome da camada é obrigatório.");
  pushHistory();
  const doc = s.doc;
  const layer = D.newLayer(clean);
  const at = s.activeLayerId ? D.layerIndex(doc, s.activeLayerId) + 1 : doc.layers.length;
  D.insertLayer(doc, layer, at);
  // garante um raster base para a camada
  if (!layer.image && !D.celModeOf(layer)) {
    const id = D.uid("img");
    s.rasters.set(id, createCanvas(doc.width, doc.height));
    layer.image = id;
  }
  s.activeLayerId = layer.id;
  touch();
  scheduleAutoSave();
  return { ok: true, id: layer.id, name: layer.name, index: at };
}

export type McpStrokeKind = "brush" | "pencil" | "eraser" | "line" | "rect" | "circle";

export interface McpStrokeParams {
  /** Camada alvo (padrão: camada ativa). */
  layerId?: string;
  /** Quadro alvo (padrão: quadro atual). */
  frame?: number;
  kind: McpStrokeKind;
  /** Pontos do traço. brush/pencil/lápis: caminho; line/rect/circle: dois pontos (início, fim). */
  points: { x: number; y: number }[];
  color?: string;
  size?: number;
}

export interface McpDrawStrokeResult {
  ok: true;
  layerId: string;
  frame: number;
  kind: McpStrokeKind;
  rasterId: RasterId | null;
  pointCount: number;
}

/** Desenha um traço (pincel, lápis, borracha, linha, retângulo ou círculo) em uma camada. */
export function mcpDrawStroke(params: McpStrokeParams): McpDrawStrokeResult {
  const st = getState();
  const doc = s.doc;
  const frame = D.clampFrame(params.frame ?? st.frame, doc);
  const layerId = params.layerId ?? st.activeLayerId;
  if (!layerId) {
    throw new Error("Nenhuma camada ativa e nenhuma layerId informada.");
  }
  const layer = D.findLayer(doc, layerId);
  if (!layer) throw new Error(`Camada não encontrada: ${layerId}`);
  if (layer.locked) throw new Error(`Camada “${layer.name}” está bloqueada.`);
  if (!layer.visible) throw new Error(`Camada “${layer.name}” está oculta.`);
  if (!params.kind) throw new Error("O tipo de traço (kind) é obrigatório.");
  if (!Array.isArray(params.points) || params.points.length === 0) {
    throw new Error("points deve ser um array não vazio de {x, y}.");
  }
  for (const pt of params.points) {
    if (!pt || typeof pt.x !== "number" || typeof pt.y !== "number" || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      throw new Error("Cada ponto de points deve ter x e y numéricos finitos.");
    }
  }

  const color = params.color ?? st.color;
  const size = Math.max(
    1,
    Math.round(params.size ?? (params.kind === "pencil" ? st.pencilSize : st.brushSize)),
  );

  pushHistory();

  // Copy-on-write: canvas exclusivo para o raster ativo da camada neste quadro.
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

  const ctx = ctx2d(canvas);
  const matrix = buildLayerMatrices(doc, frame, st.mode).get(layer.id);
  const inv = matrix ? (invert(matrix) ?? IDENTITY) : IDENTITY;
  const toLocal = (p: { x: number; y: number }): { x: number; y: number } => apply(inv, p);

  const local = params.points.map(toLocal);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = params.kind === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (params.kind === "line" && local.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(local[0].x, local[0].y);
    ctx.lineTo(local[1].x, local[1].y);
    ctx.stroke();
  } else if (params.kind === "rect" && local.length >= 2) {
    const a = local[0];
    const b = local[1];
    ctx.beginPath();
    ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    ctx.stroke();
  } else if (params.kind === "circle" && local.length >= 2) {
    const a = local[0];
    const b = local[1];
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(Math.abs(b.x - a.x) / 2, 0.5), Math.max(Math.abs(b.y - a.y) / 2, 0.5), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // brush / pencil: percorre o caminho e faz um ponto inicial (não fica furado em um ponto só).
    ctx.beginPath();
    if (local.length > 0) {
      ctx.moveTo(local[0].x, local[0].y);
      for (let i = 1; i < local.length; i++) ctx.lineTo(local[i].x, local[i].y);
    }
    ctx.stroke();
    if (local.length > 0) {
      const p = local[0];
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(size / 2, 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  const rasterId = D.activeRasterOf(layer, frame).rasterId ?? layer.image ?? null;
  touch();
  scheduleAutoSave();
  return { ok: true, layerId, frame, kind: params.kind, rasterId, pointCount: params.points.length };
}

export interface McpCreateBoneParams {
  name?: string;
  x: number;
  y: number;
  rotation?: number;
  length?: number;
  parentId?: string | null;
}

export interface McpCreateBoneResult {
  ok: true;
  bone: Bone;
}

/** Cria um osso com origem (x, y), rotação, comprimento e pai opcional. */
export function mcpCreateBone(params: McpCreateBoneParams): McpCreateBoneResult {
  const doc = s.doc;
  if (typeof params.x !== "number" || !Number.isFinite(params.x)) {
    throw new Error("O parâmetro 'x' (número) é obrigatório.");
  }
  if (typeof params.y !== "number" || !Number.isFinite(params.y)) {
    throw new Error("O parâmetro 'y' (número) é obrigatório.");
  }
  if (params.parentId !== undefined && params.parentId !== null && !D.findBone(doc, params.parentId)) {
    throw new Error(`Osso pai não encontrado: ${params.parentId}`);
  }
  pushHistory();
  const bone = D.newBone(params.name ?? D.nextBoneName(doc), {
    parentId: params.parentId ?? null,
    x: Math.round(params.x * 100) / 100,
    y: Math.round(params.y * 100) / 100,
    rotation: Number.isFinite(params.rotation) ? params.rotation : 0,
    length: Math.max(4, Math.min(LIMITS.maxSize, typeof params.length === "number" && Number.isFinite(params.length) ? params.length : 80)),
  });
  D.insertBone(doc, bone);
  touch();
  scheduleAutoSave();
  return { ok: true, bone };
}

export interface McpBindLayerToBoneResult {
  ok: true;
  layerId: string;
  boneId: string | null;
}

/** Vincula (ou desvincula, passando null) uma camada a um osso. */
export function mcpBindLayerToBone(layerId: string, boneId: string | null): McpBindLayerToBoneResult {
  const doc = s.doc;
  const layer = D.findLayer(doc, layerId);
  if (!layer) throw new Error(`Camada não encontrada: ${layerId}`);
  if (boneId !== null && !D.findBone(doc, boneId)) throw new Error(`Osso não encontrado: ${boneId}`);
  if (layer.boneId === boneId) return { ok: true, layerId, boneId: layer.boneId };
  pushHistory();
  D.bindLayer(doc, layerId, boneId);
  touch();
  scheduleAutoSave();
  return { ok: true, layerId, boneId: layer.boneId };
}

export interface McpPoseChannel {
  dx?: number;
  dy?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
}

export interface McpSetKeyframeParams {
  boneId: string;
  frame: number;
  pose: McpPoseChannel;
  easing?: Easing;
}

export interface McpSetKeyframeResult {
  ok: true;
  boneId: string;
  frame: number;
  key: Key;
}

/** Grava uma chave de pose em um quadro específico para um osso (modo Animação). */
export function mcpSetKeyframe(params: McpSetKeyframeParams): McpSetKeyframeResult {
  const st = getState();
  const doc = s.doc;
  if (!D.findBone(doc, params.boneId)) throw new Error(`Osso não encontrado: ${params.boneId}`);
  if (typeof params.frame !== "number" || !Number.isFinite(params.frame)) {
    throw new Error("O parâmetro 'frame' (número) é obrigatório.");
  }
  if (!params.pose || typeof params.pose !== "object" || Array.isArray(params.pose)) {
    throw new Error("O parâmetro 'pose' (objeto) é obrigatório.");
  }
  const pose = params.pose as McpPoseChannel;
  for (const ch of ["dx", "dy", "rotation", "scaleX", "scaleY"] as const) {
    const v = pose[ch];
    if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) {
      throw new Error(`pose.${ch} deve ser um número.`);
    }
  }
  if (params.easing !== undefined && !isEasing(params.easing)) {
    throw new Error(`easing inválido: ${params.easing}. Use: ${EASINGS.join(", ")}.`);
  }

  const frame = D.clampFrame(params.frame, doc);
  if (st.mode !== "anim") setMode("anim");
  setFrame(frame);
  const fullPose: Pose = { ...ZERO_POSE, ...pose };
  const easing = params.easing ?? DEFAULT_EASING;
  pushHistory();
  const key = D.upsertKey(doc, params.boneId, frame, fullPose, easing);
  if (!key) throw new Error(`Não foi possível criar a chave no osso ${params.boneId}.`);
  touch();
  scheduleAutoSave();
  return { ok: true, boneId: params.boneId, frame, key };
}

export interface McpLoadProjectResult {
  ok: true;
  name: string;
  width: number;
  height: number;
  layers: number;
  bones: number;
  tracks: number;
  step: StepId;
  frame: number;
}

export type McpLoadProjectOut =
  | { ok: true; name: string; width: number; height: number; layers: number; bones: number; tracks: number; step: StepId; frame: number }
  | { ok: false; error: string };

/** Carrega um projeto .cflow.json (texto JSON ou objeto já parseado). */
export async function mcpLoadProject(project: string | ProjectFile): Promise<McpLoadProjectOut> {
  try {
    let raw: ProjectFile;
    if (typeof project === "string") {
      raw = JSON.parse(project) as ProjectFile;
    } else {
      raw = project;
    }
    if (!raw || typeof raw !== "object" || raw.format !== PROJECT_FORMAT) {
      return { ok: false, error: "Arquivo não é um projeto Creative Flow 2D válido (campo 'format' ausente)." };
    }
    const doc = normalizeDoc(raw.doc);
    if (!doc) return { ok: false, error: "Documento inválido: não foi possível normalizar." };
    clearAutoSave();
    const rasters: RasterMap = new Map();
    for (const [id, saved] of Object.entries(raw.rasters ?? {})) {
      if (!saved || typeof saved.png !== "string") continue;
      try {
        const img = await loadImageFromDataURL(saved.png);
        const canvas = createCanvas(doc.width, doc.height);
        ctx2d(canvas).drawImage(img, saved.x ?? 0, saved.y ?? 0);
        rasters.set(id, canvas);
      } catch {
        // raster corrompido: mantém placeholder vazio
      }
    }
    for (const id of D.collectRasterIds(doc)) {
      if (!rasters.has(id)) rasters.set(id, createCanvas(doc.width, doc.height));
    }
    const startStep: StepId =
      doc.bones.length > 0 ? "anim" : doc.anim.tracks.length > 0 ? "anim" : doc.layers.length > 1 ? "layers" : "art";
    resetForProject(doc, rasters, startStep, 0);
    return {
      ok: true,
      name: doc.name,
      width: doc.width,
      height: doc.height,
      layers: doc.layers.length,
      bones: doc.bones.length,
      tracks: doc.anim.tracks.length,
      step: startStep,
      frame: 0,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export interface McpExportProjectParams {
  format: ExportKind;
  frame?: number;
  scale?: number;
  columns?: number;
  padding?: number;
  trim?: boolean;
}

export type McpExportProjectOut =
  | {
      ok: true;
      kind: ExportKind;
      fileName: string;
      mime: string;
      dataUrl: string;
      byteLength: number;
      width: number;
      height: number;
      frameCount?: number;
      frames?: { index: number; x: number; y: number; w: number; h: number }[];
    }
  | { ok: false; error: string };

/**
 * Exporta o projeto para PNG, spritesheet, sequência ou pacote Godot.
 * Devolve o arquivo como data URL (base64) em vez de baixar, para que o
 * servidor MCP possa retornar o conteúdo ao agente via JSON-RPC.
 */
export async function mcpExportProject(params: McpExportProjectParams): Promise<McpExportProjectOut> {
  const st = getState();
  const doc = s.doc;
  const scale =
    typeof params.scale === "number" && Number.isFinite(params.scale) && params.scale > 0
      ? params.scale
      : st.exportCfg.scale;
  const base = sanitizeBaseName(doc.name);
  const bytesToBase64 = (bytes: Uint8Array): string => {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  };

  try {
    if (params.format === "png") {
      const frame = D.clampFrame(params.frame ?? st.frame, doc);
      const canvas = renderFrameToCanvas(doc, st.rasters, frame, { scale });
      return {
        ok: true,
        kind: "png",
        fileName: `${base}_frame_${String(frame).padStart(4, "0")}.png`,
        mime: "image/png",
        dataUrl: canvas.toDataURL("image/png"),
        byteLength: 0,
        width: canvas.width,
        height: canvas.height,
        frameCount: 1,
      };
    }
    if (params.format === "sheet" || params.format === "godot") {
      const columns = Math.max(1, Math.round(params.columns ?? (st.exportCfg.columnsAuto ? autoColumns(doc.anim.duration) : st.exportCfg.columns)));
      const padding = Math.max(0, Math.round(params.padding ?? st.exportCfg.padding));
      const trim = params.trim ?? st.exportCfg.trim;
      let canvas: HTMLCanvasElement;
      let layout: SheetLayout;
      let frameSizes: { w: number; h: number }[];
      if (trim) {
        const t = renderTrimmedSheet(doc, st.rasters, { columns, padding, scale });
        canvas = t.canvas;
        layout = t.layout;
        frameSizes = t.frames.map((fr) => ({ w: fr.bounds?.w ?? 1, h: fr.bounds?.h ?? 1 }));
      } else {
        const r = renderSheetToCanvas(doc, st.rasters, { columns, padding, scale, frameCount: doc.anim.duration });
        canvas = r.canvas;
        layout = r.layout;
        frameSizes = layout.placements.map((pl) => ({ w: pl.w, h: pl.h }));
      }
      const frames = layout.placements.map((pl, i) => ({
        index: pl.frame,
        x: pl.x,
        y: pl.y,
        w: frameSizes[i].w,
        h: frameSizes[i].h,
      }));

      if (params.format === "sheet") {
        return {
          ok: true,
          kind: "sheet",
          fileName: `${base}_sheet.png`,
          mime: "image/png",
          dataUrl: canvas.toDataURL("image/png"),
          byteLength: 0,
          width: canvas.width,
          height: canvas.height,
          frameCount: layout.placements.length,
          frames,
        };
      }

      // Godot: sheet + meta JSON + GDScript num ZIP (sem compressão).
      const pngName = `${base}_godot_sheet.png`;
      const jsonName = `${base}_godot.json`;
      const gdName = `${base}_godot.gd`;
      const pngBlob = await canvasToBlob(canvas);
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
      const meta = {
        format: "creativeflow2d-spritesheet",
        version: 1,
        image: pngName,
        sheet: { width: layout.sheetW, height: layout.sheetH, columns: layout.cols, rows: layout.rows, padding: layout.padding },
        frame: { width: layout.frameW, height: layout.frameH },
        animation: { fps: doc.anim.fps, frames: layout.placements.length, loop: doc.anim.loop },
        frames,
      };
      const jsonText = JSON.stringify(meta, null, 2);
      const gdText = buildGodotScript(pngName, doc.anim.fps, doc.anim.loop, layout.placements);
      const entries = [
        { name: pngName, data: pngBytes },
        { name: jsonName, data: new TextEncoder().encode(jsonText) },
        { name: gdName, data: new TextEncoder().encode(gdText) },
      ];
      const zip = buildZip(entries);
      return {
        ok: true,
        kind: "godot",
        fileName: `${base}_godot.zip`,
        mime: "application/zip",
        dataUrl: `data:application/zip;base64,${bytesToBase64(zip)}`,
        byteLength: zip.length,
        width: canvas.width,
        height: canvas.height,
        frameCount: layout.placements.length,
        frames,
      };
    }
    if (params.format === "sequence") {
      const total = Math.max(1, Math.floor(doc.anim.duration));
      const entries: { name: string; data: Uint8Array }[] = [];
      for (let f = 0; f < total; f++) {
        const canvas = renderFrameToCanvas(doc, st.rasters, f, { scale });
        const blob = await canvasToBlob(canvas);
        entries.push({ name: frameFileName(f, total), data: new Uint8Array(await blob.arrayBuffer()) });
      }
      const zip = buildZip(entries);
      return {
        ok: true,
        kind: "sequence",
        fileName: `${base}_frames.zip`,
        mime: "application/zip",
        dataUrl: `data:application/zip;base64,${bytesToBase64(zip)}`,
        byteLength: zip.length,
        width: Math.max(1, Math.round(doc.width * scale)),
        height: Math.max(1, Math.round(doc.height * scale)),
        frameCount: total,
        frames: entries.map((_, i) => ({
          index: i,
          x: 0,
          y: 0,
          w: Math.max(1, Math.round(doc.width * scale)),
          h: Math.max(1, Math.round(doc.height * scale)),
        })),
      };
    }
    return { ok: false, error: `Formato de exportação não suportado: ${params.format}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

