import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Puzzle,
  Trash2,
} from "lucide-react";
import { cn } from "../utils/cn";
import {
  addLayer,
  bindToBone,
  deleteLayer,
  importImageFile,
  moveLayerBy,
  renameLayer,
  selectLayer,
  setLayerPart,
  toggleLayerLocked,
  toggleLayerVisible,
  useApp,
} from "../store/store";
import * as D from "../model/document";
import type { Layer } from "../model/types";
import { IconBtn } from "./kit";

function LayerRow({
  layer,
  active,
  index,
  total,
}: {
  layer: Layer;
  active: boolean;
  index: number;
  total: number;
}) {
  const app = useApp();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(layer.name);

  const startEdit = () => {
    setDraft(layer.name);
    setEditing(true);
  };
  const commit = () => {
    const n = draft.trim();
    if (n && n !== layer.name) renameLayer(layer.id, n);
    setEditing(false);
  };
  const cels = D.celModeOf(layer);

  return (
    <div
      onClick={() => selectLayer(layer.id)}
      className={cn(
        "cursor-pointer rounded-lg border px-1.5 py-1.5 transition-colors",
        active ? "border-accent/60 bg-panel2" : "border-transparent hover:bg-panel2/80",
      )}
    >
      <div className="flex items-center gap-0.5">
        <IconBtn
          title={layer.visible ? "Ocultar camada" : "Exibir camada"}
          onClick={(e) => {
            e.stopPropagation();
            toggleLayerVisible(layer.id);
          }}
        >
          {layer.visible ? <Eye size={14} /> : <EyeOff size={14} className="text-dim" />}
        </IconBtn>
        <IconBtn
          title={layer.locked ? "Desbloquear camada" : "Bloquear camada"}
          onClick={(e) => {
            e.stopPropagation();
            toggleLayerLocked(layer.id);
          }}
        >
          {layer.locked ? <Lock size={13} className="text-warn" /> : <LockOpen size={13} className="text-dim/70" />}
        </IconBtn>
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setEditing(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-7 min-w-0 flex-1 rounded-md border border-accent/50 bg-void px-1.5 text-[12px] outline-none"
          />
        ) : (
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-left text-[12px] text-ink/90 hover:text-accent"
            title={`${layer.name} — duplo clique para renomear`}
            onDoubleClick={(e) => {
              e.stopPropagation();
              startEdit();
            }}
          >
            {layer.name}
          </button>
        )}
        {cels && (
          <span title="Quadro a quadro (cels)" className="shrink-0 text-accent2">
            <Film size={12} />
          </span>
        )}
        {layer.isPart && (
          <span className="shrink-0 rounded bg-warn/15 px-1 py-0.5 text-[9px] font-semibold tracking-wide text-warn uppercase">
            parte
          </span>
        )}
      </div>

      {active && (
        <div
          className="mt-1.5 space-y-1.5 border-t border-edge pt-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <label className="flex items-center gap-2 text-[11px] text-muted">
            <span className="w-11 shrink-0">Osso</span>
            <select
              value={layer.boneId ?? ""}
              onChange={(e) => bindToBone(layer.id, e.target.value || null)}
              disabled={app.doc.bones.length === 0}
              title="Osso que move esta camada (transformação rígida)"
              className="h-7 min-w-0 flex-1 rounded-md border border-edge bg-void px-1.5 text-[11.5px] outline-none focus:border-accent/60 disabled:opacity-50"
            >
              <option value="">
                {app.doc.bones.length === 0 ? "— sem ossos —" : "— não segue osso —"}
              </option>
              {app.doc.bones.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-0.5">
            <IconBtn
              title="Mover para cima (para a frente)"
              disabled={index >= total - 1}
              onClick={() => moveLayerBy(layer.id, 1)}
            >
              <ArrowUp size={13} />
            </IconBtn>
            <IconBtn
              title="Mover para baixo (para trás)"
              disabled={index <= 0}
              onClick={() => moveLayerBy(layer.id, -1)}
            >
              <ArrowDown size={13} />
            </IconBtn>
            <IconBtn title="Renomear" onClick={startEdit}>
              <Pencil size={13} />
            </IconBtn>
            <IconBtn
              title={layer.isPart ? "Desmarcar como parte" : "Marcar como parte do personagem"}
              onClick={() => setLayerPart(layer.id, !layer.isPart)}
              className={layer.isPart ? "text-warn" : ""}
            >
              <Puzzle size={13} />
            </IconBtn>
            <span className="flex-1" />
            <IconBtn
              title="Excluir camada (Ctrl+Z desfaz)"
              className="hover:text-danger"
              onClick={() => deleteLayer(layer.id)}
            >
              <Trash2 size={13} />
            </IconBtn>
          </div>
          {layer.pivot && (
            <div className="text-[10.5px] text-dim">
              pivô em {Math.round(layer.pivot.x)}, {Math.round(layer.pivot.y)} px
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function LayersPanel() {
  const app = useApp();
  const layers = app.doc.layers;
  const reversed = [...layers].reverse();

  return (
    <section className="flex h-[42%] max-h-[430px] min-h-[170px] shrink-0 flex-col border-t border-edge bg-panel">
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-edge px-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">
          <Layers size={13} className="text-dim" />
          Camadas
          <span className="font-normal text-dim normal-case">({layers.length})</span>
        </div>
        <div className="flex items-center gap-0.5">
          <IconBtn title="Nova camada" onClick={addLayer}>
            <Plus size={14} />
          </IconBtn>
          <label
            title="Importar PNG como camada"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-panel3 hover:text-ink"
          >
            <ImageIcon size={14} />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void importImageFile(f);
              }}
            />
          </label>
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
        {reversed.length === 0 ? (
          <p className="px-2 py-6 text-center text-[11.5px] leading-relaxed text-dim">
            Nenhuma camada ainda.
            <br />
            Use + para criar ou importe um PNG.
          </p>
        ) : (
          reversed.map((layer) => (
            <LayerRow
              key={layer.id}
              layer={layer}
              active={layer.id === app.activeLayerId}
              index={layers.indexOf(layer)}
              total={layers.length}
            />
          ))
        )}
        <p className="px-1 pt-1 text-[10.5px] leading-relaxed text-dim">
          A lista vai da frente (topo) para trás (base). Selecione uma camada para ver o vínculo com ossos.
        </p>
      </div>
    </section>
  );
}
