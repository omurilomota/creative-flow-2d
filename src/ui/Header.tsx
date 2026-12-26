import { useRef, useState } from "react";
import { ChevronDown, Redo2, Undo2 } from "lucide-react";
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
  onClick,
}: {
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full rounded-none px-3 py-2 text-left transition-colors hover:bg-[#0a0a0a]"
    >
      <div className="text-[12px] font-mono font-bold text-ink uppercase">{title}</div>
    </button>
  );
}

export function Header() {
  const app = useApp();
  const [menu, setMenu] = useState<"examples" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-2 border-edge bg-bg px-3">
      <div className="mr-2 flex items-center gap-2">
        <div className="text-[13px] font-mono font-bold tracking-tight">
          CREATIVE FLOW <span className="text-accent">2D</span>
        </div>
      </div>

      <div className="mx-1 h-6 w-[2px] bg-edge2" />

      <Btn variant="ghost" onClick={() => setDialog("new")} title="Novo documento">
        Novo
      </Btn>
      <Btn variant="ghost" onClick={() => fileRef.current?.click()} title="Abrir um projeto salvo (.cflow.json)">
        Abrir
      </Btn>
      <Btn variant="ghost" onClick={() => void saveProject()} title="Salvar projeto no computador (Ctrl+S)">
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
          Exemplos
          <ChevronDown size={12} />
        </Btn>
        {menu === "examples" && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
            <div className="absolute left-0 z-50 mt-1 w-64 rounded-none border-2 border-edge bg-bg p-0 shadow-industrial">
              <MenuItem title="Mascote animado" onClick={() => {
                setMenu(null);
                loadDemo("rigged");
              }} />
              <MenuItem title="Partes para montar" onClick={() => {
                setMenu(null);
                loadDemo("parts");
              }} />
              <MenuItem title="Lutador de jogo de luta" onClick={() => {
                setMenu(null);
                loadDemo("fight");
              }} />
            </div>
          </>
        )}
      </div>

      <div className="mx-1 h-6 w-[2px] bg-edge2" />

      <IconBtn title="Desfazer (Ctrl+Z)" onClick={() => undo()} disabled={!canUndo()}>
        <Undo2 size={15} />
      </IconBtn>
      <IconBtn title="Refazer (Ctrl+Shift+Z)" onClick={() => redo()} disabled={!canRedo()}>
        <Redo2 size={15} />
      </IconBtn>

      <div className="ml-auto flex min-w-0 items-center gap-2 pl-2">
        <div className="hidden min-w-0 flex-col items-end leading-tight md:flex" title={app.doc.name}>
          <div className="max-w-[280px] truncate text-[11px] font-mono text-ink">{app.doc.name}</div>
        </div>
        <Btn variant="outline" onClick={() => setDialog("help")} title="Guia rápido, atalhos e limitações do MVP">
          Ajuda
        </Btn>
      </div>
    </header>
  );
}
