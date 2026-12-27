import { useEffect, useState, type ReactNode } from "react";
import { FileDown, FilePlus2, HelpCircle, Keyboard, Package, RotateCcw, Save, X } from "lucide-react";
import { Btn, Hint, IconBtn, Kbd, Label, NumField, Seg, TextField } from "./kit";
import {
  newProject,
  projectFileName,
  resetShortcuts,
  saveProjectAs,
  setDialog,
  setShortcut,
  stripProjectExtension,
  useApp,
  type SaveFormat,
} from "../store/store";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_DEFS,
  describeShortcut,
  shortcutTokenFromEvent,
  type ShortcutAction,
} from "../model/shortcuts";
import { LIMITS } from "../model/types";
import { STEP_LABEL, STEP_ORDER, STEP_TAGLINE } from "../model/flow";

function Overlay({
  children,
  onClose,
  title,
  icon,
  wide,
}: {
  children: ReactNode;
  onClose: () => void;
  title: string;
  icon: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#000000]/85 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[86vh] w-full flex-col overflow-hidden rounded-none border-2 border-edge bg-panel shadow-industrial ${
          wide ? "max-w-2xl" : "max-w-lg"
        }`}
      >
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-2 border-edge px-4">
          {icon}
          <h2 className="flex-1 text-[13px] font-mono font-bold text-ink uppercase">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            title="Fechar (Esc)"
            className="grid h-8 w-8 place-items-center rounded-none border-2 border-edge text-muted hover:bg-[#0a0a0a] hover:text-ink"
          >
            <X size={15} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

const PRESETS = [
  { label: "512 × 512", w: 512, h: 512 },
  { label: "640 × 640", w: 640, h: 640 },
  { label: "800 × 600", w: 800, h: 600 },
  { label: "1024 × 1024", w: 1024, h: 1024 },
];

function NewProjectDialog() {
  const [name, setName] = useState("Meu personagem");
  const [w, setW] = useState(640);
  const [h, setH] = useState(640);
  const valid =
    Number.isFinite(w) &&
    Number.isFinite(h) &&
    w >= LIMITS.minSize &&
    w <= LIMITS.maxSize &&
    h >= LIMITS.minSize &&
    h <= LIMITS.maxSize;

  return (
    <Overlay
      title="Novo documento"
      icon={<FilePlus2 size={16} className="text-accent" />}
      onClose={() => setDialog(null)}
    >
      <div className="space-y-4">
        <p className="text-[12px] leading-relaxed text-muted font-mono">
          O documento define as dimensões finais das exportações. O fundo é sempre transparente e a arte
          pode ser desenhada ou importada de um PNG. Substitui o documento atual — salve antes se precisar
          (Ctrl+S).
        </p>
        <label className="block space-y-1">
          <Label>Nome</Label>
          <TextField value={name} onChange={setName} placeholder="Meu personagem" autoFocus />
        </label>
        <div className="space-y-1.5">
          <Label>Dimensões (px)</Label>
          <div className="flex gap-1.5">
            <NumField
              label="L"
              value={w}
              min={LIMITS.minSize}
              max={LIMITS.maxSize}
              className="flex-1"
              onChange={(v) => setW(Math.round(v))}
            />
            <NumField
              label="A"
              value={h}
              min={LIMITS.minSize}
              max={LIMITS.maxSize}
              className="flex-1"
              onChange={(v) => setH(Math.round(v))}
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="chip"
                onClick={() => {
                  setW(p.w);
                  setH(p.h);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <Hint>
          <span className="font-mono">
            O documento novo começa com uma camada vazia, 24 quadros a 12 fps e loop ligado. Tudo isso pode
            ser mudado depois, sem perder a arte.
          </span>
        </Hint>
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={() => setDialog(null)}>
            Cancelar
          </Btn>
          <Btn variant="solid" disabled={!valid} onClick={() => newProject(w, h, name)}>
            <FilePlus2 size={14} />
            Criar documento
          </Btn>
        </div>
      </div>
    </Overlay>
  );
}

function SaveAsDialog() {
  const app = useApp();
  const [name, setName] = useState(app.doc.name);
  const [format, setFormat] = useState<SaveFormat>("json");
  const [busy, setBusy] = useState(false);
  const trimmed = stripProjectExtension(name);
  const valid = trimmed.length > 0;
  const preview = projectFileName(name, format);

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const ok = await saveProjectAs(name, format);
    setBusy(false);
    if (ok) setDialog(null);
  };

  return (
    <Overlay
      title="Salvar como"
      icon={<Save size={16} className="text-accent" />}
      onClose={() => setDialog(null)}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-[12px] leading-relaxed text-muted font-mono">
          Escolha o nome e o formato do arquivo. O documento passa a usar este nome, então o próximo{" "}
          <Kbd>Ctrl</Kbd> <Kbd>S</Kbd> salva por cima com as mesmas opções.
        </p>

        <label className="block space-y-1">
          <Label>Nome do arquivo</Label>
          <TextField
            value={name}
            onChange={setName}
            placeholder="meu-personagem"
            autoFocus
            title="Nome sem extensão — o formato escolhido adiciona .cflow.json ou .cflow.zip"
          />
        </label>

        <div className="space-y-1.5">
          <Label>Formato</Label>
          <Seg<SaveFormat>
            className="w-full"
            value={format}
            onChange={setFormat}
            options={[
              {
                value: "json",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <FileDown size={12} /> .cflow.json
                  </span>
                ),
                title: "JSON legível: documento + imagens em dataURL (arquivo maior, fácil de versionar)",
              },
              {
                value: "zip",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Package size={12} /> .cflow.zip
                  </span>
                ),
                title: "Pacote compactado: doc.json + PNGs binários em rasters/ (arquivo menor)",
              },
            ]}
          />
          <div className="border-2 border-edge bg-panel2 px-2 py-1.5 text-[11px] font-mono text-muted">
            será salvo como <b className="text-ink">{preview}</b>
          </div>
        </div>

        <Hint>
          <span className="font-mono">
            {format === "zip"
              ? "O ZIP guarda doc.json e cada raster como PNG binário — ideal para projetos grandes."
              : "O JSON embute os rasters como dataURL — ideal para inspecionar e versionar no Git."}
          </span>
        </Hint>

        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={() => setDialog(null)}>
            Cancelar
          </Btn>
          <Btn variant="solid" type="submit" disabled={!valid || busy} title="Salvar o projeto com este nome e formato">
            <Save size={14} />
            {busy ? "Salvando…" : "Salvar como"}
          </Btn>
        </div>
      </form>
    </Overlay>
  );
}

function Shortcut({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-2 border-edge2 py-2 last:border-b-0">
      <span className="text-[11px] font-mono text-muted">{label}</span>
      <span className="flex shrink-0 gap-2">
        {keys.map((k) => (
          <Kbd key={k}>{k}</Kbd>
        ))}
      </span>
    </div>
  );
}

function ShortcutKeys({ token }: { token: string }) {
  const parts = describeShortcut(token);
  if (!parts) return <span className="text-[11px] font-mono text-dim">sem atalho</span>;
  return (
    <span className="flex flex-wrap justify-end gap-1.5">
      {parts.split("+").map((k) => (
        <Kbd key={k}>{k}</Kbd>
      ))}
    </span>
  );
}

/** Editor de atalhos: clique em "Alterar" e pressione a combinação desejada. */
function ShortcutsDialog() {
  const app = useApp();
  const [capturing, setCapturing] = useState<ShortcutAction | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      // Captura antes de qualquer outro handler (inclusive o global do App).
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        setCapturing(null);
        return;
      }
      const token = shortcutTokenFromEvent(e);
      if (!token) return; // só modificadores: continua esperando
      setShortcut(capturing, token);
      setCapturing(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [capturing]);

  const groups = [
    { title: "Ferramentas", defs: SHORTCUT_DEFS.filter((d) => d.group === "Ferramentas") },
    { title: "Comandos", defs: SHORTCUT_DEFS.filter((d) => d.group === "Comandos") },
  ];

  return (
    <Overlay
      title="Atalhos de teclado"
      icon={<Keyboard size={16} className="text-accent" />}
      onClose={() => setDialog(null)}
      wide
    >
      <div className="space-y-4">
        <p className="text-[12px] leading-relaxed text-muted font-mono">
          Clique em <b className="text-ink">Alterar</b> e pressione a combinação desejada. Se a tecla já
          estiver em uso, as duas ações trocam de atalho. <Kbd>Esc</Kbd> cancela a captura.
        </p>

        {groups.map((g) => (
          <div key={g.title}>
            <Label className="mb-2">{g.title}</Label>
            <div className="border-2 border-edge">
              {g.defs.map((d) => {
                const token = app.shortcuts[d.action];
                const isCapturing = capturing === d.action;
                return (
                  <div
                    key={d.action}
                    className={`flex items-center justify-between gap-3 border-b border-2 border-edge2 px-2.5 py-1.5 last:border-b-0 ${
                      isCapturing ? "bg-[#0d0a00]" : ""
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-mono text-ink">{d.label}</span>
                    <span className="min-w-[96px] shrink-0 text-right">
                      {isCapturing ? (
                        <span className="animate-pulse-dot text-[11px] font-mono text-accent">
                          pressione a tecla…
                        </span>
                      ) : (
                        <ShortcutKeys token={token} />
                      )}
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <Btn
                        variant={isCapturing ? "solid" : "ghost"}
                        onClick={() => setCapturing(isCapturing ? null : d.action)}
                        title={isCapturing ? "Cancelar a captura" : `Definir um novo atalho para ${d.label}`}
                      >
                        {isCapturing ? "Cancelar" : "Alterar"}
                      </Btn>
                      <IconBtn
                        title={`Remover o atalho de ${d.label}`}
                        disabled={!token || isCapturing || DEFAULT_SHORTCUTS[d.action] === token}
                        onClick={() => setShortcut(d.action, "")}
                      >
                        <X size={12} />
                      </IconBtn>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <Hint>
          <span className="font-mono">
            Setas, Home/End e 1–6 (etapas) são fixos. Os atalhos ficam salvos no navegador e valem só para
            este dispositivo.
          </span>
        </Hint>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Btn variant="ghost" onClick={() => resetShortcuts()} title="Voltar a todos os atalhos padrão">
            <RotateCcw size={13} />
            Restaurar padrão
          </Btn>
          <Btn variant="solid" onClick={() => setDialog(null)}>
            Fechar
          </Btn>
        </div>
      </div>
    </Overlay>
  );
}

function HelpDialog() {
  const app = useApp();
  return (
    <Overlay
      title="Guia rápido"
      icon={<HelpCircle size={16} className="text-accent" />}
      onClose={() => setDialog(null)}
      wide
    >
      <div className="space-y-4 text-[12px] leading-relaxed text-muted font-mono">
        <p>
          Desenhe, organize as partes, crie o esqueleto, anime e exporte no mesmo documento.{" "}
          <b className="text-ink">Repouso / Animação</b> alterna entre a pose de descanso e o quadro atual.
        </p>

        <div>
          <Label className="mb-2">Primeiros passos</Label>
          <p className="text-[11px] leading-relaxed text-muted font-mono">
            1. Desenhe a primeira parte na tela (pincel <Kbd>B</Kbd>).{" "}
            2. Separe cada membro em sua própria camada (seleção <Kbd>S</Kbd> → separar em nova camada).{" "}
            3. Defina um pivô em cada parte (ferramenta pivô <Kbd>J</Kbd>).{" "}
            4. Crie ossos nos pivôs (ferramenta osso <Kbd>K</Kbd>, modo Repouso).{" "}
            5. Anime criando poses por quadro (modo Animação).{" "}
            6. Exporte o desenho animado (PNG / GIF / sprite sheet).
          </p>
        </div>

        <div>
          <Label className="mb-2">Etapas</Label>
          <ol className="space-y-1">
            {STEP_ORDER.map((id, i) => (
              <li key={id} className="flex gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-none border-2 border-edge bg-panel2 text-[10px] font-mono font-bold text-ink">
                  {i + 1}
                </span>
                <span className="text-ink">{STEP_LABEL[id]}</span>{" — "}
                <span>{STEP_TAGLINE[id]}</span>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <Label className="mb-2">Atalhos</Label>
          <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
            <div>
              {SHORTCUT_DEFS.filter((d) => d.group === "Ferramentas").map((d) => (
                <Shortcut
                  key={d.action}
                  label={d.label}
                  keys={describeShortcut(app.shortcuts[d.action]).split("+").filter(Boolean)}
                />
              ))}
            </div>
            <div>
              {SHORTCUT_DEFS.filter((d) => d.group === "Comandos").map((d) => (
                <Shortcut
                  key={d.action}
                  label={d.label}
                  keys={describeShortcut(app.shortcuts[d.action]).split("+").filter(Boolean)}
                />
              ))}
              <Shortcut keys={["←", "→"]} label="Quadro" />
              <Shortcut keys={["Home", "End"]} label="Primeiro / último quadro" />
              <Shortcut keys={["1", "…", "6"]} label="Etapa" />
            </div>
          </div>
        </div>

        <div>
          <Label className="mb-2">Limitações do MVP</Label>
          <ul className="space-y-1 text-[11px]">
            <li>Transformações rígidas (sem skinning, IK ou deformação).</li>
            <li>Um osso por camada; sem máscaras, mesclagem ou efeitos.</li>
            <li>Interpolação linear entre chaves; sem editor de curvas.</li>
            <li>Projeto em JSON local; nada de nuvem.</li>
          </ul>
        </div>

        <div className="pt-2 border-t border-2 border-edge2 flex items-center gap-2">
          <span className="text-[10px] text-dim font-mono">Dicas dispensadas:</span>
          <Btn variant="ghost" onClick={() => window.location.reload()} title="Limpa as dicas dispensadas e recarrega o guia">
            Mostrar todas as dicas novamente
          </Btn>
        </div>
      </div>
    </Overlay>
  );
}

export function Dialogs() {
  const app = useApp();
  if (app.dialog === "new") return <NewProjectDialog />;
  if (app.dialog === "saveAs") return <SaveAsDialog />;
  if (app.dialog === "shortcuts") return <ShortcutsDialog />;
  if (app.dialog === "help") return <HelpDialog />;
  return null;
}
