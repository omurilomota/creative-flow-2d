import { useEffect, useRef } from "react";
import {
  Bone as BoneIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Diamond,
  Film,
  Ghost,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { cn } from "../utils/cn";
import {
  addCelAtFrame,
  addHoldKey,
  firstFrame,
  getState,
  goToClip,
  lastFrame,
  nextFrame,
  prevFrame,
  selectBone,
  setFrame,
  toggleOnion,
  togglePlay,
  toggleTimeline,
  useApp,
} from "../store/store";
import * as D from "../model/document";
import type { Bone, Doc } from "../model/types";
import { IconBtn } from "./kit";
import { clipTint } from "./clipTint";

const ROW_H = 22;

function cellWidthFor(duration: number): number {
  return duration <= 32 ? 24 : duration <= 80 ? 14 : 8;
}

function flattenBones(bones: Bone[]): { bone: Bone; depth: number }[] {
  const out: { bone: Bone; depth: number }[] = [];
  const seen = new Set<string>();
  const byParent = new Map<string | null, Bone[]>();
  for (const b of bones) {
    const key = b.parentId && bones.some((x) => x.id === b.parentId) ? b.parentId : null;
    const list = byParent.get(key) ?? [];
    list.push(b);
    byParent.set(key, list);
  }
  const walk = (parent: string | null, depth: number) => {
    for (const b of byParent.get(parent) ?? []) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      out.push({ bone: b, depth });
      walk(b.id, depth + 1);
    }
  };
  walk(null, 0);
  for (const b of bones) {
    if (!seen.has(b.id)) {
      seen.add(b.id);
      out.push({ bone: b, depth: 0 });
    }
  }
  return out;
}

interface BoneRow {
  kind: "bone";
  bone: Bone;
  depth: number;
  keyFrames: number[];
}

interface CelRow {
  kind: "cels";
  layerId: string;
  name: string;
  cels: number[];
}

type Row = BoneRow | CelRow;

function frameFromEvent(e: React.MouseEvent<HTMLDivElement>, cellW: number, duration: number): number {
  const rect = e.currentTarget.getBoundingClientRect();
  const f = Math.floor((e.clientX - rect.left) / cellW);
  return Math.max(0, Math.min(duration - 1, f));
}

function BoneTrackRow({
  row,
  cellW,
  width,
  active,
  frame,
  duration,
}: {
  row: BoneRow;
  cellW: number;
  width: number;
  active: boolean;
  frame: number;
  duration: number;
}) {
  return (
    <div
      onClick={(e) => {
        setFrame(frameFromEvent(e, cellW, duration));
        selectBone(row.bone.id);
      }}
      onDoubleClick={(e) => addHoldKey(row.bone.id, frameFromEvent(e, cellW, duration))}
      title="Clique para ir ao quadro e selecionar o osso · duplo clique cria uma chave de espera"
      className={cn(
        "relative cursor-pointer border-b border-2 border-edge2 transition-colors",
        active ? "bg-[#0a0a0a]" : "hover:bg-[#1a1a1a]",
      )}
      style={{ height: ROW_H, width }}
    >
      {row.keyFrames.map((f) => (
        <button
          key={f}
          type="button"
          title={`Chave no quadro ${f}`}
          onClick={(e) => {
            e.stopPropagation();
            setFrame(f);
            selectBone(row.bone.id);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className="absolute top-1/2 grid h-4 w-4 -translate-x-1/2 -translate-y-1/2 place-items-center"
          style={{ left: f * cellW + cellW / 2 }}
        >
          <Diamond
            size={6}
            className="size-6"
            fill={f === frame ? "#eab308" : "#f97316"}
          />
        </button>
      ))}
    </div>
  );
}

function CelTrackRow({
  row,
  cellW,
  width,
  frame,
  duration,
}: {
  row: CelRow;
  cellW: number;
  width: number;
  frame: number;
  duration: number;
}) {
  return (
    <div
      onClick={(e) => setFrame(frameFromEvent(e, cellW, duration))}
      onDoubleClick={(e) => addCelAtFrame(frameFromEvent(e, cellW, duration))}
      title="Clique para ir ao quadro · duplo clique cria um cel (cópia do anterior)"
      className="relative cursor-pointer border-b border-2 border-edge2 transition-colors hover:bg-[#1a1a1a]"
      style={{ height: ROW_H, width }}
    >
      {row.cels.map((f, i) => {
        const next = i + 1 < row.cels.length ? row.cels[i + 1] : duration;
        return (
          <div key={f}>
            <div
              className="absolute top-1/2 h-[10px] -translate-y-1/2 rounded-none bg-[#2a2a2a]"
              style={{
                left: f * cellW + cellW / 2,
                width: Math.max(0, (next - f) * cellW - 3),
              }}
            />
            <button
              type="button"
              title={`Cel do quadro ${f} (segura até o próximo cel)`}
              onClick={(e) => {
                e.stopPropagation();
                setFrame(f);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              className="absolute top-1/2 grid h-4 w-4 -translate-x-1/2 -translate-y-1/2 place-items-center"
              style={{ left: f * cellW + cellW / 2 }}
            >
              <span
                className={cn(
                  "block h-[7px] w-[7px] rounded-none",
                  f === frame ? "bg-accent" : "bg-accent2",
                )}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function Timeline() {
  const app = useApp();
  const gridRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);

  // Keep the playhead visible while playing.
  useEffect(() => {
    if (!app.playing) return;
    const el = gridRef.current;
    if (!el) return;
    const cw = cellWidthFor(getState().doc.anim.duration);
    const x = app.frame * cw;
    if (x < el.scrollLeft + cw || x > el.scrollLeft + el.clientWidth - cw * 3) {
      el.scrollLeft = Math.max(0, x - el.clientWidth * 0.4);
    }
  }, [app.frame, app.playing]);

  if (!app.timelineOpen) return null;

  const doc: Doc = app.doc;
  const duration = doc.anim.duration;
  const cellW = cellWidthFor(duration);
  const labelEvery = cellW >= 20 ? 2 : cellW >= 12 ? 5 : 10;
  const trackW = duration * cellW + 32;
  const activeLayer = D.findLayer(doc, app.activeLayerId);
  const rows: Row[] = [];

  if (activeLayer && D.celModeOf(activeLayer)) {
    rows.push({
      kind: "cels",
      layerId: activeLayer.id,
      name: activeLayer.name,
      cels: D.celFrameList(activeLayer),
    });
  }
  for (const { bone, depth } of flattenBones(doc.bones)) {
    const track = doc.anim.tracks.find((t) => t.boneId === bone.id);
    rows.push({ kind: "bone", bone, depth, keyFrames: (track?.keys ?? []).map((k) => k.frame) });
  }
  const poseFrames = D.animatedFrames(doc).length;
  const clips = doc.anim.clips;
  const activeClip = D.getClipAtFrame(doc, app.frame);
  const activeClipIndex = activeClip ? clips.indexOf(activeClip) : -1;

  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = Math.floor((e.clientX - rect.left) / cellW);
    setFrame(Math.max(0, Math.min(duration - 1, f)));
  };

  return (
    <section className="flex h-[220px] shrink-0 flex-col border-t border-2 border-edge bg-bg">
      <header className="flex h-10 shrink-0 items-center gap-0.5 border-b border-2 border-edge px-3 bg-bg">
        <IconBtn title="Primeiro quadro (Home)" onClick={firstFrame}>
          <SkipBack size={15} />
        </IconBtn>
        <IconBtn title="Quadro anterior (←)" onClick={prevFrame}>
          <ChevronLeft size={16} />
        </IconBtn>
        <button
          type="button"
          title="Reproduzir / pausar (Espaço)"
          onClick={togglePlay}
          className={cn(
            "grid h-8 w-10 place-items-center rounded-none border-2 border-edge transition-colors",
            app.playing
              ? "bg-accent text-[#050505] border-accent shadow-industrial"
              : "bg-panel border-edge text-ink hover:bg-[#1a1a1a] hover:text-accent",
          )}
        >
          {app.playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <IconBtn title="Próximo quadro (→)" onClick={nextFrame}>
          <ChevronRight size={16} />
        </IconBtn>
        <IconBtn title="Último quadro (End)" onClick={lastFrame}>
          <SkipForward size={15} />
        </IconBtn>

        <div className="ml-1.5 flex h-7 items-center gap-1 rounded-none border-2 border-edge bg-bg px-2 text-[11px] font-mono text-muted">
          quadro <b className="text-ink tabular-nums">{app.frame}</b>
          <span className="text-dim font-mono">/ {duration - 1}</span>
          {app.playing && <span className="animate-pulse-dot ml-1 h-1.5 w-1.5 rounded-none bg-accent" />}
        </div>
        {activeClip && (
          <div
            className="flex h-7 max-w-[170px] items-center gap-1.5 rounded-none border-2 border-edge bg-bg px-2 text-[11px] font-mono"
            title={`Clipe ativo: ${activeClip.name} (quadros ${activeClip.startFrame}–${activeClip.endFrame})`}
          >
            <span className={cn("h-2 w-2 shrink-0 rounded-none", clipTint(activeClipIndex).dot)} />
            <span className="truncate text-ink">{activeClip.name}</span>
            <span className="shrink-0 text-[10px] text-dim">
              {activeClip.loop ? "loop" : "1x"}
            </span>
          </div>
        )}
        <button
          type="button"
          title="Onion skin (película): mostra o desenho do quadro anterior com 30% de opacidade, facilitando a animação quadro a quadro"
          onClick={toggleOnion}
          className={cn(
            "ml-1 flex h-7 items-center gap-1.5 rounded-none border-2 border-edge px-2 text-[11px] font-mono uppercase transition-colors",
            app.onion
              ? "border-accent bg-accent text-[#050505]"
              : "border-edge text-muted hover:text-ink",
          )}
        >
          <Ghost size={13} />
          Película (onion)
        </button>

        <span className="flex-1" />
        <span className="hidden text-[11px] text-dim font-mono lg:inline">
          {doc.anim.fps} fps · {poseFrames} {poseFrames === 1 ? "pose" : "poses"} com chave ·{" "}
          {doc.layers.some((l) => D.celModeOf(l)) ? "quadro a quadro ativo" : "sem cels"}
        </span>
        <IconBtn title="Recolher a linha do tempo" onClick={toggleTimeline} className="ml-1">
          <ChevronDown size={15} />
        </IconBtn>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex w-[148px] shrink-0 flex-col border-r border-2 border-edge bg-bg">
          <div className="flex h-[42px] shrink-0 flex-col border-b border-2 border-edge">
            <div className="h-[22px] border-b border-edge2" />
            <div className="flex h-[20px] items-center px-1.5 text-[9px] font-mono uppercase tracking-tight text-dim">
              Clipes
            </div>
          </div>
          <div ref={labelsRef} className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
            {rows.length === 0 ? (
              <div className="px-3 py-3 text-[11px] leading-relaxed text-dim font-mono">
                Sem trilhas ainda.
                <br />
                Crie ossos e poses para animar.
              </div>
            ) : (
              rows.map((r) =>
                r.kind === "bone" ? (
                  <button
                    key={`l-${r.bone.id}`}
                    type="button"
                    onClick={() => selectBone(r.bone.id)}
                    className={cn(
                      "flex w-full items-center gap-1.5 pr-2 text-left text-[11.5px] font-mono transition-colors",
                      r.bone.id === app.activeBoneId ? "bg-[#0a0a0a] text-ink" : "text-muted hover:bg-[#0a0a0a] hover:text-ink",
                    )}
                    style={{ height: ROW_H, paddingLeft: 8 + r.depth * 10 }}
                  >
                    <BoneIcon
                      size={11}
                      className={cn(
                        "shrink-0",
                        r.bone.id === app.activeBoneId ? "text-accent" : "text-accent2",
                      )}
                    />
                    <span className="truncate">{r.bone.name}</span>
                  </button>
                ) : (
                  <div
                    key="l-cels"
                    className="flex items-center gap-1.5 bg-[#0a0a0a] pr-2 text-[11.5px] font-mono text-accent2"
                    style={{ height: ROW_H, paddingLeft: 8 }}
                    title={`Cels da camada ativa “${r.name}”`}
                  >
                    <Film size={11} className="shrink-0" />
                    <span className="truncate">{r.name}</span>
                  </div>
                ),
              )
            )}
          </div>
        </div>

        <div
          ref={gridRef}
          className="relative min-w-0 flex-1 overflow-auto"
          onScroll={(e) => {
            if (labelsRef.current) labelsRef.current.scrollTop = e.currentTarget.scrollTop;
          }}
        >
          <div className="relative" style={{ width: trackW }}>
            <div
              className="sticky top-0 z-10 border-b border-2 border-edge bg-bg"
              style={{ width: trackW }}
            >
              <div
                className="relative h-[22px] border-b border-edge2"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrub(e);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) scrub(e);
                }}
              >
                {Array.from({ length: duration }, (_, f) =>
                  f % labelEvery === 0 ? (
                    <span
                      key={f}
                      className="pointer-events-none absolute top-1 text-[9.5px] text-dim font-mono tabular-nums"
                      style={{ left: f * cellW + 3 }}
                    >
                      {f}
                    </span>
                  ) : null,
                )}
              </div>

              {/* faixa de clipes: um bloco colorido por ação da linha do tempo */}
              <div className="relative h-[20px] bg-[#0a0a0a]">
                {clips.map((clip, i) => {
                  const tint = clipTint(i);
                  const width = (clip.endFrame - clip.startFrame + 1) * cellW;
                  const isActive = clip === activeClip;
                  return (
                    <button
                      key={`${clip.name}-${clip.startFrame}-${i}`}
                      type="button"
                      onClick={() => goToClip(i)}
                      title={`${clip.name} · quadros ${clip.startFrame}–${clip.endFrame}${
                        clip.loop ? " · loop" : ""
                      } · clique para ir ao início`}
                      className={cn(
                        "absolute top-0 flex h-full items-center overflow-hidden border-r-2 border-edge px-1 text-left text-[9px] font-mono uppercase transition-colors hover:brightness-125",
                        tint.bar,
                        tint.text,
                        isActive && "ring-1 ring-inset ring-accent",
                      )}
                      style={{ left: clip.startFrame * cellW, width }}
                    >
                      <span className="truncate">{clip.name}</span>
                      {clip.loop && <span className="ml-1 shrink-0 opacity-60">↻</span>}
                    </button>
                  );
                })}
                {clips.length === 0 && (
                  <span className="pointer-events-none absolute top-0.5 left-2 text-[9px] font-mono uppercase text-[#3a3a3a]">
                    Sem clipes — crie um no painel de animação
                  </span>
                )}
              </div>
            </div>

            {rows.map((r) =>
              r.kind === "bone" ? (
                <BoneTrackRow
                  key={`r-${r.bone.id}`}
                  row={r}
                  cellW={cellW}
                  width={trackW}
                  active={r.bone.id === app.activeBoneId}
                  frame={app.frame}
                  duration={duration}
                />
              ) : (
                <CelTrackRow
                  key="r-cels"
                  row={r}
                  cellW={cellW}
                  width={trackW}
                  frame={app.frame}
                  duration={duration}
                />
              ),
            )}

            {rows.length === 0 && (
              <div className="p-4 text-[11.5px] leading-relaxed text-dim font-mono">
                As trilhas aparecem aqui: uma linha por osso, com as chaves em cada quadro. Ative “Quadro a
                quadro” na camada ativa para desenhar cels e vê-los nesta linha do tempo.
              </div>
            )}

            <div
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-accent"
              style={{ left: app.frame * cellW + cellW / 2 }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
