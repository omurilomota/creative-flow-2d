import { useRef, useState } from "react";
import {
  Brush,
  ChevronDown,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  Redo2,
  Save,
  Sparkles,
  Undo2,
} from "lucide-react";
import { Btn, IconBtn } from "./kit";
import {
  canRedo,
  canUndo,
  loadDemo,
  openProjectFile,
  redo,
  saveProject,
  setDialog,
  undo,
  useApp,
} from "../store/store";

function MenuItem({
  title,
  desc,
  onClick,
}: {
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-panel3"
    >
      <div className="text-[12px] font-medium text-ink">{title}</div>
      <div className="mt-0.5 text-[11px] leading-snug text-muted">{desc}</div>
    </button>
  );
}

export function Header() {
  const app = useApp();
  const [menu, setMenu] = useState<"examples" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-edge bg-panel px-3">
      <div className="mr-2 flex items-center gap-2">
        <div className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-void shadow-md shadow-black/20">
          <Brush size={16} strokeWidth={2.3} />
        </div>
        <div className="leading-tight">
          <div className="text-[13px] font-semibold tracking-tight">
            Creative Flow <span className="text-accent">2D</span>
          </div>
          <div className="text-[10px] text-dim">desenho · esqueleto · animação · exportação</div>
        </div>
      </div>

      <div className="mx-1 h-6 w-px bg-edge" />

      <Btn variant="ghost" onClick={() => setDialog("new")} title="Novo documento">
        <FilePlus2 size={14} />
        Novo
      </Btn>
      <Btn variant="ghost" onClick={() => fileRef.current?.click()} title="Abrir um projeto salvo (.cflow.json)">
        <FolderOpen size={14} />
        Abrir
      </Btn>
      <Btn variant="ghost" onClick={() => void saveProject()} title="Salvar projeto no computador (Ctrl+S)">
        <Save size={14} />
        Salvar
      </Btn>
      <input
        ref={fileRef}
        type="file"
        accept=".json,.cflow,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void openProjectFile(f);
        }}
      />

      <div className="relative">
        <Btn
          variant="ghost"
          onClick={() => setMenu(menu === "examples" ? null : "examples")}
          title="Abrir um documento de exemplo"
        >
          <Sparkles size={14} />
          Exemplos
          <ChevronDown size={12} />
        </Btn>
        {menu === "examples" && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
            <div className="absolute left-0 z-50 mt-1 w-76 rounded-xl border border-edge bg-panel p-1.5 shadow-xl shadow-black/35">
              <MenuItem
                title="Mascote animado"
                desc="Personagem completo: 6 partes, pivôs, 6 ossos e 5 poses (aceno com o braço)."
                onClick={() => {
                  setMenu(null);
                  loadDemo("rigged");
                }}
              />
              <MenuItem
                title="Partes para montar"
                desc="O mascote desmontado em uma única camada, para praticar seleção, separação, pivôs e ossos."
                onClick={() => {
                  setMenu(null);
                  loadDemo("parts");
                }}
              />
            </div>
          </>
        )}
      </div>

      <div className="mx-1 h-6 w-px bg-edge" />

      <IconBtn title="Desfazer (Ctrl+Z)" onClick={() => undo()} disabled={!canUndo()}>
        <Undo2 size={15} />
      </IconBtn>
      <IconBtn title="Refazer (Ctrl+Shift+Z)" onClick={() => redo()} disabled={!canRedo()}>
        <Redo2 size={15} />
      </IconBtn>

      <div className="ml-auto flex min-w-0 items-center gap-2 pl-2">
        <div className="hidden min-w-0 flex-col items-end leading-tight md:flex" title={app.doc.name}>
          <div className="max-w-[280px] truncate text-[12px] text-ink">{app.doc.name}</div>
          <div className="text-[10px] whitespace-nowrap text-dim">
            {app.doc.width}×{app.doc.height} px · {app.doc.anim.fps} fps · {app.doc.anim.duration} quadros
          </div>
        </div>
        <Btn
          variant="outline"
          onClick={() => setDialog("help")}
          title="Guia rápido, atalhos e limitações do MVP"
        >
          <HelpCircle size={14} />
          Ajuda
        </Btn>
      </div>
    </header>
  );
}
