import { Fragment } from "react";
import type { LucideIcon } from "lucide-react";
import { Bone, Brush, Check, ChevronDown, ChevronRight, ChevronUp, Film, Layers, Package, Puzzle } from "lucide-react";
import { cn } from "../utils/cn";
import { useApp, setMode, setStep, toggleTimeline } from "../store/store";
import { getFlowStatus, STEP_LABEL, STEP_ORDER, STEP_TAGLINE, type StepId } from "../model/flow";
import { Seg } from "./kit";

const STEP_ICON: Record<StepId, LucideIcon> = {
  art: Brush,
  layers: Layers,
  parts: Puzzle,
  rig: Bone,
  anim: Film,
  export: Package,
};

export function FlowRail() {
  const app = useApp();
  const status = getFlowStatus(app.doc);

  return (
    <nav className="flex h-11 shrink-0 items-center gap-2 border-b border-edge bg-bg px-3">
      <div className="flex min-w-0 flex-1 items-center gap-0.5">
        {STEP_ORDER.map((id, i) => {
          const done = status[id];
          const current = app.step === id;
          const Icon = STEP_ICON[id];
          return (
            <Fragment key={id}>
              {i > 0 && <ChevronRight size={12} className="shrink-0 text-edge2" />}
              <button
                type="button"
                onClick={() => setStep(id)}
                title={`${STEP_TAGLINE[id]} — etapa ${i + 1} de 6 (tecla ${i + 1})`}
                className={cn(
                  "focus-ring flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] whitespace-nowrap transition-colors",
                  current
                    ? "bg-panel3 text-ink ring-1 ring-accent/60"
                    : "text-muted hover:bg-panel2 hover:text-ink",
                )}
              >
                <span
                  className={cn(
                    "grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-semibold",
                    current
                      ? "bg-accent text-void"
                      : done
                        ? "bg-accent2/15 text-accent2"
                        : "bg-panel2 text-dim",
                  )}
                >
                  {done && !current ? <Check size={12} strokeWidth={3} /> : i + 1}
                </span>
                <Icon size={13} className={current ? "text-accent" : "text-dim"} />
                <span>{STEP_LABEL[id]}</span>
              </button>
            </Fragment>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div
          className="hidden h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel px-2 text-[11.5px] text-muted xl:flex"
          title="As ferramentas mudam conforme a etapa. O modo indica se você edita o repouso ou o quadro atual."
        >
          <Film size={12} className="text-dim" />
          quadro <b className="text-ink tabular-nums">{app.frame}</b>
          <span className="text-dim">/ {app.doc.anim.duration - 1}</span>
        </div>
        <button
          type="button"
          onClick={toggleTimeline}
          title={app.timelineOpen ? "Recolher a linha do tempo" : "Mostrar a linha do tempo"}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11.5px] whitespace-nowrap transition-colors",
            app.timelineOpen
              ? "border-edge bg-panel text-muted hover:text-ink"
              : "border-edge bg-panel text-muted hover:border-edge2 hover:text-ink",
          )}
        >
          <Film size={12} className="text-dim" />
          Linha do tempo
          {app.timelineOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
        <Seg
          value={app.mode}
          onChange={(m) => setMode(m)}
          options={[
            { value: "rest", label: "Repouso", title: "Pose de descanso: arte 1:1, ossos na posição original" },
            { value: "anim", label: "Animação", title: "Quadro atual: ossos e partes na pose animada" },
          ]}
        />
      </div>
    </nav>
  );
}
