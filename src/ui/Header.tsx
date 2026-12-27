import { useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink, GraduationCap, Image, Keyboard, Redo2, Save, Undo2 } from "lucide-react";
import { Btn, IconBtn } from "./kit";
import {
  AUTO_SAVE_KEY,
  canRedo,
  canUndo,
  importImageFile,
  loadDemo,
  loadTemplate,
  openProjectFile,
  redo,
  saveProject,
  startTutorial,
  setDialog,
  undo,
  useApp,
} from "../store/store";
import { describeShortcut } from "../model/shortcuts";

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
  const saveKey = describeShortcut(app.shortcuts.save);
  const saveAsKey = describeShortcut(app.shortcuts.saveAs);
  const [menu, setMenu] = useState<"examples" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [lastAutoSave, setLastAutoSave] = useState<Date | null>(null);

  // Indicação visual de autossave: acompanha mudanças no localStorage do store.
  useEffect(() => {
    let prev = localStorage.getItem(AUTO_SAVE_KEY);
    const id = setInterval(() => {
      const raw = localStorage.getItem(AUTO_SAVE_KEY);
      if (raw && raw !== prev) {
        prev = raw;
        setLastAutoSave(new Date());
      }
    }, 2000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 overflow-hidden border-b border-2 border-edge bg-bg px-3">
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
      <Btn
        variant="ghost"
        onClick={() => void saveProject()}
        title={saveKey ? `Salvar projeto no computador (${saveKey})` : "Salvar projeto no computador"}
      >
        Salvar
      </Btn>
      <Btn
        variant="ghost"
        onClick={() => setDialog("saveAs")}
        title={saveAsKey ? `Salvar com outro nome/formato (${saveAsKey})` : "Salvar com outro nome/formato"}
        aria-label="Salvar como"
      >
        <Save size={13} />
        <span className="hidden xl:inline">Salvar como</span>
      </Btn>
      <Btn
        variant="ghost"
        onClick={() => importRef.current?.click()}
        title="Importar PNG/JPG como uma nova camada"
        aria-label="Importar imagem"
      >
        <Image size={13} />
        <span className="hidden lg:inline">Importar</span>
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
      <input
        ref={importRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void importImageFile(f);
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
              <MenuItem title="Branco" onClick={() => {
                setMenu(null);
                void loadTemplate("blank");
              }} />
              <MenuItem title="Personagem" onClick={() => {
                setMenu(null);
                void loadTemplate("character");
              }} />
              <MenuItem title="Personagem rigado" onClick={() => {
                setMenu(null);
                void loadTemplate("rigged-character");
              }} />
            </div>
          </>
        )}
      </div>

      <div className="mx-1 h-6 w-[2px] bg-edge2" />

      <IconBtn
        title={`Desfazer${describeShortcut(app.shortcuts.undo) ? ` (${describeShortcut(app.shortcuts.undo)})` : ""}`}
        onClick={() => undo()}
        disabled={!canUndo()}
      >
        <Undo2 size={15} />
      </IconBtn>
      <IconBtn
        title={`Refazer${describeShortcut(app.shortcuts.redo) ? ` (${describeShortcut(app.shortcuts.redo)})` : ""}`}
        onClick={() => redo()}
        disabled={!canRedo()}
      >
        <Redo2 size={15} />
      </IconBtn>
      <span className="mx-1 hidden whitespace-nowrap text-[10px] font-mono text-dim lg:inline">
        ↺ {app.past.length} · ↻ {app.future.length}
      </span>
      {lastAutoSave && (
        <div className="flex items-center gap-1 text-[10px] font-mono">
          <span className="h-1.5 w-1.5 rounded-none bg-accent" />
          <span className="text-ink">
            Salvo{" "}
            {lastAutoSave.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      )}

      <div className="ml-auto flex min-w-0 items-center gap-2 pl-2">
        <div className="hidden min-w-0 flex-col items-end leading-tight xl:flex" title={app.doc.name}>
          <div className="max-w-[280px] truncate text-[11px] font-mono text-ink">{app.doc.name}</div>
        </div>
        <Btn
          variant="ghost"
          onClick={() => startTutorial()}
          title="Reabrir tutorial do Artista Supremo"
          aria-label="Reabrir tutorial"
        >
          <GraduationCap size={13} />
          <span className="hidden lg:inline">Reabrir tutorial</span>
        </Btn>
        <Btn
          variant="ghost"
          onClick={() => setDialog("shortcuts")}
          title="Personalizar os atalhos de teclado"
          aria-label="Atalhos de teclado"
        >
          <Keyboard size={13} />
          <span className="hidden lg:inline">Atalhos</span>
        </Btn>
        <Btn variant="outline" onClick={() => setDialog("help")} title="Guia rápido, atalhos e limitações do MVP">
          Ajuda
        </Btn>
        <Btn
          variant="ghost"
          onClick={() => window.open("/docs/introducao.md", "_blank", "noopener")}
          title="Abrir a documentação completa em uma nova aba"
          aria-label="Documentação"
        >
          <span className="hidden xl:inline">Documentação</span>
          <ExternalLink size={11} />
        </Btn>
      </div>
    </header>
  );
}
