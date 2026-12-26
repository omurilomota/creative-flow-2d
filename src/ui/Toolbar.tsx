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
  Pencil,
  Pipette,
  Square,
  SquareDashed,
  Wand,
} from "lucide-react";
import { cn } from "../utils/cn";
import { fitView, setTool, useApp } from "../store/store";
import type { ToolId } from "../model/flow";

const TOOLS: { id: ToolId; icon: LucideIcon; label: string; key: string; groupStart?: boolean }[] = [
  { id: "select", icon: SquareDashed, label: "Seleção retangular", key: "S" },
  { id: "brush", icon: Brush, label: "Pincel", key: "B" },
  { id: "pencil", icon: Pencil, label: "Lápis pixel-perfect", key: "L" },
  { id: "eraser", icon: Eraser, label: "Borracha", key: "E" },
  { id: "circle", icon: Circle, label: "Círculo / Elipse", key: "C", groupStart: true },
  { id: "rect", icon: Square, label: "Retângulo", key: "R" },
  { id: "line", icon: Minus, label: "Linha reta", key: "" },
  { id: "floodFill", icon: Droplet, label: "Balde de tinta", key: "G", groupStart: true },
  { id: "colorPicker", icon: Pipette, label: "Conta-gotas", key: "I" },
  { id: "magicWand", icon: Wand, label: "Varinha mágica", key: "M" },
  { id: "bone", icon: Bone, label: "Ossos (criar, girar, mover)", key: "K", groupStart: true },
  { id: "pivot", icon: Crosshair, label: "Pivô da parte", key: "J", groupStart: true },
  { id: "pan", icon: Hand, label: "Mover a tela", key: "H", groupStart: true },
];

export function Toolbar() {
  const app = useApp();
  return (
    <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-2 border-edge bg-panel py-2">
      {TOOLS.map((t) => {
        const Icon = t.icon;
        const active = app.tool === t.id;
        return (
          <div key={t.id} className="w-full">
            {t.groupStart && <div className="mx-auto mb-1 h-[2px] w-6 bg-edge2" />}
            <div className="flex w-full justify-center">
              <button
                type="button"
                title={t.key ? `${t.label} (${t.key})` : t.label}
                onClick={() => setTool(t.id)}
                className={cn(
                  "focus-ring grid h-8 w-8 place-items-center rounded-none border-2 border-edge bg-transparent text-muted shadow-industrial hover:bg-[#0a0a0a] hover:text-ink",
                  active && "bg-accent text-[#050505] border-accent shadow-industrial",
                )}
              >
                <Icon size={17} strokeWidth={1.9} />
              </button>
            </div>
          </div>
        );
      })}
      <div className="my-1 h-[2px] w-6 bg-edge2" />
      <button
        type="button"
        title="Ajustar o documento à tela (F)"
        onClick={() => fitView()}
        className="focus-ring grid h-8 w-8 place-items-center rounded-none border-2 border-edge bg-transparent text-muted shadow-industrial hover:bg-[#0a0a0a] hover:text-ink"
      >
        <Maximize size={16} strokeWidth={1.9} />
      </button>
    </div>
  );
}
