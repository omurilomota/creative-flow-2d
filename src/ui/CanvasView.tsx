import { useEffect, useRef, useState } from "react";
import { Brush, Eraser, Maximize, Pencil, X, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "../utils/cn";
import {
  addLayer,
  createBoneAtPivot,
  dismissHint,
  fitView,
  getState,
  panBy,
  selectLayer,
  separateSelection,
  setBrushSize,
  setColor,
  setEraserSize,
  setMode,
  setPencilSize,
  setStep,
  setTool,
  setViewport,
  toggleOnion,
  useApp,
  zoomAt,
  zoomBy,
  zoomTo,
  type AppState,
} from "../store/store";
import {
  beginToolGesture,
  cancelToolGesture,
  endToolGesture,
  getDraft,
  getGesturePreview,
  getLayerMovePreview,
  getLayerRotatePreview,
  moveToolGesture,
} from "../store/interaction";
import { buildLayerMatrices, buildRenderPlan } from "../model/renderPlan";
import {
  IDENTITY,
  apply,
  type Mat,
  mul,
  poseMapAt,
  rotateMat,
  translateMat,
  worldMatrices,
} from "../model/transform";
import type { Vec2 } from "../model/types";
import { getHint, type HintAction, type StepId, type ToolId } from "../model/flow";
import { describeShortcut, type ShortcutAction } from "../model/shortcuts";
import type { EditMode } from "../model/renderPlan";
import * as D from "../model/document";
import { drawOps, drawScene, type SceneBoneView, type ScenePivotView } from "../render/render";

const PRESETS = ["#eab308", "#f97316", "#ef4444", "#a3a3a3", "#1a1a1a", "#333333", "#0f0f0f"];

/* -------------------------------------------------------------- chrome */

function ColorPick() {
  const app = useApp();
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="color"
        value={app.color}
        onChange={(e) => setColor(e.target.value)}
        title="Cor do pincel"
        className="h-6 w-7 rounded-none"
      />
      {PRESETS.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          onClick={() => setColor(c)}
          className={cn(
            "h-4 w-4 rounded-none border-2 border-edge transition-transform",
            app.color.toLowerCase() === c && "ring-2 ring-accent",
          )}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

function barText(className: string) {
  return `text-[11px] font-sans uppercase ${className}`;
}

function OptionsBar() {
  const app = useApp();
  const tool = app.tool;
  return (
    <div
      className="absolute top-4 left-1/2 z-20 flex h-10 max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 overflow-hidden rounded-none border-2 border-edge bg-bg px-2.5 whitespace-nowrap shadow-industrial"
    >
      {tool === "brush" && (
        <>
          <Brush size={14} className="shrink-0 text-accent" />
          <span className={barText("text-ink")}>PINCEL</span>
          <span className={barText("text-dim")}>TAMANHO</span>
          <input
            type="range"
            min={1}
            max={80}
            value={app.brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="w-24"
          />
          <span className="w-9 text-right text-[11.5px] text-ink tabular-nums font-sans">
            {app.brushSize}px
          </span>
          <div className="h-5 w-[2px] bg-edge2" />
          <ColorPick />
        </>
      )}
      {tool === "pencil" && (
        <>
          <Pencil size={14} className="shrink-0 text-accent" />
          <span className={barText("text-ink")}>LÁPIS</span>
          <span className={barText("text-dim")}>PIXEL</span>
          <input
            type="range"
            min={1}
            max={8}
            value={app.pencilSize}
            onChange={(e) => setPencilSize(Number(e.target.value))}
            className="w-20"
          />
          <span className="w-8 text-right text-[11.5px] text-ink tabular-nums font-sans">
            {app.pencilSize}px
          </span>
          <div className="h-5 w-[2px] bg-edge2" />
          <ColorPick />
        </>
      )}
      {tool === "eraser" && (
        <>
          <Eraser size={14} className="shrink-0 text-accent" />
          <span className={barText("text-ink")}>BORRACHA</span>
          <span className={barText("text-dim")}>TAMANHO</span>
          <input
            type="range"
            min={2}
            max={120}
            value={app.eraserSize}
            onChange={(e) => setEraserSize(Number(e.target.value))}
            className="w-24"
          />
          <span className="w-9 text-right text-[11.5px] text-ink tabular-nums font-sans">
            {app.eraserSize}px
          </span>
        </>
      )}
      {tool === "select" && <span className={barText("text-ink")}><b className="font-mono">SELEÇÃO</b></span>}
      {tool === "bone" && <span className={barText("text-ink")}><b className="font-mono">OSSO</b></span>}
      {tool === "pivot" && <span className={barText("text-ink")}><b className="font-mono">PIVÔ</b></span>}
      {tool === "pan" && <span className={barText("text-ink")}><b className="font-mono">MOVER TELA</b></span>}
      {tool === "circle" && <span className={barText("text-ink")}><b className="font-mono">CÍRCULO / ELIPSE</b></span>}
      {tool === "rect" && <span className={barText("text-ink")}><b className="font-mono">RETÂNGULO</b></span>}
      {tool === "line" && <span className={barText("text-ink")}><b className="font-mono">LINHA RETA</b></span>}
      {tool === "floodFill" && <span className={barText("text-ink")}><b className="font-mono">BALDE DE TINTA</b></span>}
      {tool === "colorPicker" && <span className={barText("text-ink")}><b className="font-mono">CONTA-GOTAS</b></span>}
      {tool === "magicWand" && <span className={barText("text-ink")}><b className="font-mono">VARINHA MÁGICA</b></span>}
      <div className="h-5 w-[2px] bg-edge2" />
      <span
        className="text-[10px] font-mono uppercase text-dim"
        title="Atalho configurável da ferramenta ativa (veja em Atalhos)"
      >
        tecla{" "}
        <b className="text-ink">
          {describeShortcut(app.shortcuts[tool as ShortcutAction] ?? "") || "—"}
        </b>
      </span>
    </div>
  );
}

function runHintAction(a: HintAction): void {
  switch (a.kind) {
    case "tool":
      setTool(a.payload as ToolId);
      break;
    case "step":
      setStep(a.payload as StepId);
      break;
    case "mode":
      setMode(a.payload === "anim" ? "anim" : ("rest" as EditMode));
      break;
    case "separate":
      separateSelection();
      break;
    case "bone-at-pivot":
      createBoneAtPivot();
      break;
    case "onion":
      if (!getState().onion) toggleOnion();
      break;
    case "new-layer":
      addLayer();
      break;
    case "select-layer":
      if (a.payload) selectLayer(a.payload);
      break;
  }
}

function HintCard() {
  const app = useApp();
  const hint = getHint(
    {
      step: app.step,
      mode: app.mode,
      frame: app.frame,
      activeLayerId: app.activeLayerId,
      hasSelection: app.selection !== null,
      onion: app.onion,
    },
    app.doc,
  );
  if (!hint || app.dismissedHints.includes(hint.key)) return null;
  return (
    <div className="pointer-events-none absolute bottom-4 left-0 right-[176px] z-20 flex justify-center pl-4">
      <div
        className="pointer-events-auto flex max-w-3xl items-center gap-2 rounded-none border-2 border-edge bg-bg px-2 py-1 shadow-industrial"
      >
        <p className="text-[10px] leading-none text-muted font-sans">{hint.text}</p>
        {hint.actions.map((a, i) => (
          <button
            key={`${a.kind}-${a.label}`}
            type="button"
            onClick={() => runHintAction(a)}
            className={cn(
              "h-6 rounded-none border-2 border-edge px-2 text-[10px] font-mono uppercase whitespace-nowrap transition-colors",
              i === 0
                ? "bg-accent text-[#050505] border-accent shadow-industrial"
                : "text-muted hover:bg-[#0a0a0a] hover:text-ink hover:border-edge2",
            )}
          >
            {a.label}
          </button>
        ))}
        <button
          type="button"
          title="Dispensar sugestão"
          onClick={() => dismissHint(hint.key)}
          className="grid h-6 w-6 place-items-center rounded-none border-2 border-edge text-dim hover:bg-[#0a0a0a] hover:text-ink"
        >
          <X size={11} />
        </button>
      </div>
    </div>
  );
}

function ZoomCluster() {
  const app = useApp();
  return (
    <div className="absolute right-4 bottom-4 z-20 flex h-8 items-center gap-0.5 rounded-none border-2 border-edge bg-bg px-0.5 shadow-industrial">
      <button
        type="button"
        title="Reduzir zoom"
        onClick={() => zoomBy(1 / 1.25)}
        className="grid h-6 w-6 place-items-center rounded-none border-2 border-edge text-muted hover:bg-[#0a0a0a] hover:text-ink"
      >
        <ZoomOut size={12} />
      </button>
      <button
        type="button"
        title="Zoom 100%"
        onClick={() => zoomTo(1)}
        className="h-6 w-12 rounded-none border-2 border-edge text-[10px] font-mono tabular-nums text-ink"
      >
        {Math.round(app.view.zoom * 100)}%
      </button>
      <button
        type="button"
        title="Aumentar zoom"
        onClick={() => zoomBy(1.25)}
        className="grid h-6 w-6 place-items-center rounded-none border-2 border-edge text-muted hover:bg-[#0a0a0a] hover:text-ink"
      >
        <ZoomIn size={12} />
      </button>
      <div className="mx-0.5 h-4 w-[2px] bg-edge2" />
      <button
        type="button"
        title="Ajustar à tela (F)"
        onClick={() => fitView()}
        className="grid h-6 w-6 place-items-center rounded-none border-2 border-edge text-muted hover:bg-[#0a0a0a] hover:text-ink"
      >
        <Maximize size={11} />
      </button>
    </div>
  );
}

function Toasts() {
  const app = useApp();
  if (app.toasts.length === 0) return null;
  return (
    <div className="pointer-events-none absolute bottom-4 right-4 z-30 flex flex-col gap-2">
      {app.toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto max-w-xs border-2 border-edge bg-bg p-2 text-[11px] leading-snug shadow-industrial text-ink",
            t.kind === "warn" ? "border-2 border-accent text-accent bg-[#0d0a00]" : null,
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------- feedback numérico do arrasto */

function DragFeedback({ pointer }: { pointer: { x: number; y: number } }) {
  const preview = getGesturePreview();
  if (!preview) return null;
  const isMove = preview.kind === "move";
  return (
    <div
      className="pointer-events-none fixed z-50 flex items-center gap-1.5 rounded-none border-2 border-edge bg-bg px-2 py-0.5 shadow-industrial text-[11px] font-mono text-ink whitespace-nowrap"
      style={{ left: pointer.x + 12, top: pointer.y + 12 }}
    >
      {isMove ? (
        <>
          <span className="text-dim">X:</span>
          <span className="tabular-nums">{Math.round(preview.dx)}px</span>
          <span className="text-dim mx-1">Y:</span>
          <span className="tabular-nums">{Math.round(preview.dy)}px</span>
        </>
      ) : (
        <>
          <span className="text-dim">Rot:</span>
          <span className="tabular-nums">{Math.round(preview.deg)}°</span>
        </>
      )}
    </div>
  );
}

/**
 * Desenha, sobre o frame já renderizado, o fantasma da camada que está sendo
 * arrastada (mover ou rotacionar), o pivô destacado e, para rotação, o arco
 * angular em torno do pivô. Tudo em espaço de documento, sobrepondo o desenho
 * definitivo para mostrar para onde a camada vai antes de soltar o botão.
 */
function drawLayerPreview(ctx: CanvasRenderingContext2D, st: AppState, dpr: number): void {
  const movePrev = getLayerMovePreview();
  const rotatePrev = getLayerRotatePreview();
  if (!movePrev && !rotatePrev) return;

  const doc = st.doc;
  const layer = D.findLayer(doc, (movePrev ?? rotatePrev!)!.layerId);
  if (!layer) return;
  const active = D.activeRasterOf(layer, st.frame);
  if (!active.rasterId) return;
  const raster = st.rasters.get(active.rasterId);
  if (!raster) return;

  const { zoom, panX, panY } = st.view;
  const matrix = buildLayerMatrices(doc, st.frame, st.mode).get(layer.id) ?? IDENTITY;

  let center: Vec2;
  let previewMat: Mat;
  if (movePrev) {
    center = layer.pivot ? apply(matrix, layer.pivot) : { x: doc.width / 2, y: doc.height / 2 };
    previewMat = mul(translateMat(movePrev.offset.x, movePrev.offset.y), matrix);
  } else {
    center = rotatePrev!.center;
    const theta = rotatePrev!.rotation;
    previewMat = mul(
      mul(translateMat(center.x, center.y), mul(rotateMat(theta), translateMat(-center.x, -center.y))),
      matrix,
    );
  }

  // Espaço do documento: mesma transformação usada por drawScene para o conteúdo.
  ctx.save();
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * panX, dpr * panY);

  // Fantasma da camada na posição alvo: mais opaco, com destaque.
  ctx.save();
  ctx.globalAlpha = 0.45;
  drawOps(
    ctx,
    [{ layerId: layer.id, rasterId: active.rasterId, matrix: previewMat, cel: false }],
    st.rasters,
  );
  ctx.restore();

  // Contorno dos cantos da camada na posição alvo.
  const corners = [
    { x: 0, y: 0 },
    { x: doc.width, y: 0 },
    { x: doc.width, y: doc.height },
    { x: 0, y: doc.height },
  ].map((c) => apply(previewMat, c));
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#eab308";
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (const c of corners.slice(1)) ctx.lineTo(c.x, c.y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Arco de rotação em torno do pivô, com seta na posição atual.
  if (rotatePrev) {
    const radius = Math.max(40, Math.hypot(center.x - rotatePrev.current.x, center.y - rotatePrev.current.y));
    ctx.save();
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, rotatePrev.startAngle, rotatePrev.currentAngle);
    ctx.stroke();
    const end = {
      x: center.x + Math.cos(rotatePrev.currentAngle) * radius,
      y: center.y + Math.sin(rotatePrev.currentAngle) * radius,
    };
    ctx.beginPath();
    ctx.arc(end.x, end.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#eab308";
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // volta para a transformação de tela (apenas dpr)

  // Pivô destacado (círculo maior, amarelo #eab308) em coordenadas de tela.
  const sc = { x: panX + center.x * zoom, y: panY + center.y * zoom };
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = 9;
  ctx.strokeStyle = "#eab308";
  ctx.fillStyle = "#eab308";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sc.x, sc.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sc.x - r - 2, sc.y);
  ctx.lineTo(sc.x + r + 2, sc.y);
  ctx.moveTo(sc.x, sc.y - r - 2);
  ctx.lineTo(sc.x, sc.y + r + 2);
  ctx.stroke();
  ctx.fillStyle = "#050505";
  ctx.beginPath();
  ctx.arc(sc.x, sc.y, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ---------------------------------------------------------- canvas view */

export function CanvasView() {
  const app = useApp();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panRef = useRef<{ x: number; y: number } | null>(null);
  const pointerRef = useRef<number | null>(null);
  const [panning, setPanning] = useState(false);
  /** Posição atual do ponteiro em coordenadas de tela (atualizada apenas durante arrasto). */
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  // Measure the viewport for fit/zoom maths.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setViewport(Math.max(0, Math.round(r.width)), Math.max(0, Math.round(r.height)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const k = e.ctrlKey ? 0.012 : 0.0018;
      zoomAt(cx, cy, Math.exp(-e.deltaY * k));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const draw = () => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const cssW = Math.max(1, wrap.clientWidth);
    const cssH = Math.max(1, wrap.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(cssW * dpr);
    const bh = Math.round(cssH * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const st = getState();
    const doc = st.doc;
    const plan = buildRenderPlan(doc, st.frame, { mode: st.mode, onion: st.onion });
    const clean = st.playing || st.step === "export";

    const bones: SceneBoneView[] = [];
    if (!clean && (st.step === "rig" || st.step === "anim")) {
      const poses = poseMapAt(doc, st.frame);
      const worlds = worldMatrices(doc.bones, st.mode === "anim" ? (id) => poses.get(id) : undefined);
      for (const bone of doc.bones) {
        const world = worlds.get(bone.id);
        if (world) bones.push({ bone, world, selected: bone.id === st.activeBoneId });
      }
    }

    const pivots: ScenePivotView[] = [];
    if (!clean && (st.step === "parts" || st.step === "rig" || st.step === "anim" || st.tool === "pivot")) {
      const matrices = buildLayerMatrices(doc, st.frame, st.mode);
      for (const layer of doc.layers) {
        if (!layer.pivot || !layer.isPart) continue;
        pivots.push({
          layerId: layer.id,
          docPoint: apply(matrices.get(layer.id) ?? IDENTITY, layer.pivot),
          active: layer.id === st.activeLayerId,
        });
      }
    }

    drawScene(ctx, {
      doc,
      rasters: st.rasters,
      plan,
      view: st.view,
      dpr,
      cssW,
      cssH,
      bones,
      pivots,
      selection: st.selection,
      draft: getDraft(),
    });

    // Pré-visualização visual durante arrasto de camada (mover / rotacionar):
    // fantasma da camada na posição alvo, pivô destacado e arco de rotação.
    drawLayerPreview(ctx, st, dpr);
  };

  // Redraw after every render (every store touch re-renders this component).
  useEffect(() => {
    draw();
  });

  const toDoc = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const st = getState();
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - st.view.panX) / st.view.zoom,
      y: (clientY - rect.top - st.view.panY) / st.view.zoom,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = getState();
    if (e.button === 1 || st.tool === "pan") {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      panRef.current = { x: e.clientX, y: e.clientY };
      setPanning(true);
      return;
    }
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerRef.current = e.pointerId;
    beginToolGesture(toDoc(e.clientX, e.clientY));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panRef.current) {
      const p = panRef.current;
      panBy(e.clientX - p.x, e.clientY - p.y);
      panRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    if (pointerRef.current !== e.pointerId) return;
    setPointer({ x: e.clientX, y: e.clientY });
    moveToolGesture(toDoc(e.clientX, e.clientY));
  };

  const onPointerUp = () => {
    if (panRef.current) {
      panRef.current = null;
      setPanning(false);
      return;
    }
    if (pointerRef.current !== null) {
      pointerRef.current = null;
      endToolGesture();
    }
  };

  const onPointerCancel = () => {
    panRef.current = null;
    pointerRef.current = null;
    setPanning(false);
    cancelToolGesture();
  };

  const cursor = panning ? "grabbing" : app.tool === "pan" ? "grab" : app.tool === "bone" ? "default" : "crosshair";

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none select-none"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      />
      <OptionsBar />
      <HintCard />
      <ZoomCluster />
      <Toasts />
      {pointer && <DragFeedback pointer={pointer} />}
    </div>
  );
}
