import type { LucideIcon } from "lucide-react";
import {
  Bone,
  Brush,
  Circle,
  Crosshair,
  Droplet,
  Eraser,
  Hand,
  Maximize,
  Minus,
  Move,
  Pencil,
  Pipette,
  RotateCcw,
  Square,
  SquareDashed,
  Wand,
} from "lucide-react";
import { cn } from "../utils/cn";
import { fitView, setTool, useApp } from "../store/store";
import type { ToolId } from "../model/flow";
import { describeShortcut, formatShortcut, type ShortcutAction } from "../model/shortcuts";

interface ToolDef {
  id: ToolId;
  icon: LucideIcon;
  label: string;
  groupStart?: boolean;
}

/** Ferramentas da barra; a tecla vem do mapa de atalhos configurável do store. */
const TOOLS: ToolDef[] = [
  { id: "select", icon: SquareDashed, label: "Seleção retangular" },
  { id: "brush", icon: Brush, label: "Pincel" },
  { id: "pencil", icon: Pencil, label: "Lápis pixel-perfect" },
  { id: "eraser", icon: Eraser, label: "Borracha" },
  { id: "circle", icon: Circle, label: "Círculo / Elipse", groupStart: true },
  { id: "rect", icon: Square, label: "Retângulo" },
  { id: "line", icon: Minus, label: "Linha reta" },
  { id: "floodFill", icon: Droplet, label: "Balde de tinta", groupStart: true },
  { id: "colorPicker", icon: Pipette, label: "Conta-gotas" },
  { id: "magicWand", icon: Wand, label: "Varinha mágica" },
  { id: "bone", icon: Bone, label: "Ossos (criar, girar, mover)", groupStart: true },
  { id: "pivot", icon: Crosshair, label: "Pivô da parte", groupStart: true },
  { id: "pan", icon: Hand, label: "Mover a tela", groupStart: true },
  { id: "moveLayer", icon: Move, label: "Mover camada", groupStart: true },
  { id: "rotateLayer", icon: RotateCcw, label: "Rotacionar camada" },
];

/** Etiqueta do atalho exibida sob o ícone (ex.: "B", "Ctrl+S", "—"). */
function ShortcutBadge({ token }: { token: string }) {
  const parts = formatShortcut(token);
  const label = parts.length > 0 ? parts.join("+") : "—";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute right-0 bottom-0 max-w-[34px] truncate rounded-none px-0.5 text-[7.5px] leading-[9px] font-mono uppercase",
        parts.length > 0 ? "text-dim" : "text-[#3a3a3a]",
      )}
    >
      {label}
    </span>
  );
}

export function Toolbar() {
  const app = useApp();
  return (
    <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-2 border-edge bg-panel py-2">
      {TOOLS.map((t) => {
        const Icon = t.icon;
        const active = app.tool === t.id;
        const token = app.shortcuts[t.id as ShortcutAction] ?? "";
        const hint = describeShortcut(token);
        return (
          <div key={t.id} className="w-full">
            {t.groupStart && <div className="mx-auto mb-1 h-[2px] w-6 bg-edge2" />}
            <div className="flex w-full justify-center">
              <button
                type="button"
                title={hint ? `${t.label} (${hint})` : `${t.label} · sem atalho`}
                aria-keyshortcuts={hint || undefined}
                onClick={() => setTool(t.id)}
                className={cn(
                  "focus-ring relative grid h-8 w-8 place-items-center rounded-none border-2 border-edge bg-transparent text-muted shadow-industrial hover:bg-[#0a0a0a] hover:text-ink",
                  active && "bg-accent text-[#050505] border-accent shadow-industrial",
                )}
              >
                <Icon size={17} strokeWidth={1.9} />
                <span className={cn(active && "pointer-events-none opacity-70")}>
                  <ShortcutBadge token={token} />
                </span>
              </button>
            </div>
          </div>
        );
      })}
      <div className="my-1 h-[2px] w-6 bg-edge2" />
      <button
        type="button"
        title={`Ajustar o documento à tela${describeShortcut(app.shortcuts.fitView) ? ` (${describeShortcut(app.shortcuts.fitView)})` : ""}`}
        onClick={() => fitView()}
        className="focus-ring relative grid h-8 w-8 place-items-center rounded-none border-2 border-edge bg-transparent text-muted shadow-industrial hover:bg-[#0a0a0a] hover:text-ink"
      >
        <Maximize size={16} strokeWidth={1.9} />
        <ShortcutBadge token={app.shortcuts.fitView} />
      </button>
    </div>
  );
}
