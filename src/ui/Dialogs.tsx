import { useState, type ReactNode } from "react";
import { FilePlus2, HelpCircle, Info, X } from "lucide-react";
import { Btn, Hint, Kbd, Label, NumField, TextField } from "./kit";
import { newProject, setDialog, useApp } from "../store/store";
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

function Shortcut({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-2 border-edge2 py-1.5 last:border-b-0">
      <span className="text-[11px] font-mono text-muted">{label}</span>
      <span className="flex shrink-0 gap-1">
        {keys.map((k) => (
          <Kbd key={k}>{k}</Kbd>
        ))}
      </span>
    </div>
  );
}

function HelpDialog() {
  return (
    <Overlay
      title="Guia rápido"
      icon={<HelpCircle size={16} className="text-accent" />}
      onClose={() => setDialog(null)}
      wide
    >
      <div className="space-y-5 text-[12px] leading-relaxed text-muted font-mono">
        <p>
          O Creative Flow 2D é um ambiente único: você desenha, organiza as partes, cria o esqueleto, anima e
          exporta no mesmo documento, sem exportar nem importar entre módulos. As seis etapas são um guia,
          não uma obrigação: você pode pular, voltar e usar qualquer ferramenta a qualquer momento. O botão{" "}
          <b className="text-ink">Repouso / Animação</b> define se o canvas mostra a pose de descanso (arte
          1:1) ou o quadro atual da animação.
        </p>

        <div>
          <Label className="mb-2">O fluxo em seis etapas</Label>
          <ol className="space-y-1.5">
            {STEP_ORDER.map((id, i) => (
              <li key={id} className="flex gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-none border-2 border-edge bg-panel2 text-[10px] font-mono font-bold text-ink">
                  {i + 1}
                </span>
                <span>
                  <b className="text-ink">{STEP_LABEL[id]}</b> — {STEP_TAGLINE[id]}.
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <Label className="mb-2">Atalhos</Label>
          <div className="grid gap-x-8 md:grid-cols-2">
            <div>
              <Shortcut keys={["B"]} label="Pincel" />
              <Shortcut keys={["L"]} label="Lápis pixel-perfect" />
              <Shortcut keys={["E"]} label="Borracha" />
              <Shortcut keys={["S"]} label="Seleção retangular" />
              <Shortcut keys={["K"]} label="Ossos (criar, girar, mover)" />
              <Shortcut keys={["J"]} label="Pivô da parte" />
              <Shortcut keys={["H"]} label="Mover a tela" />
            </div>
            <div>
              <Shortcut keys={["F"]} label="Ajustar à tela" />
              <Shortcut keys={["Espaço"]} label="Reproduzir / pausar" />
              <Shortcut keys={["←", "→"]} label="Quadro anterior / próximo" />
              <Shortcut keys={["Home", "End"]} label="Primeiro / último quadro" />
              <Shortcut keys={["Ctrl", "Z"]} label="Desfazer" />
              <Shortcut keys={["Ctrl", "Shift", "Z"]} label="Refazer" />
              <Shortcut keys={["1", "…", "6"]} label="Ir para a etapa" />
            </div>
          </div>
        </div>

        <div>
          <Label className="mb-2">Boas práticas deste MVP</Label>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Desenhe cada parte em sua camada, ou desenhe junto e separe com a seleção retangular na etapa
              Camadas.
            </li>
            <li>
              O pivô é o ponto de articulação da parte. O osso criado no pivô gira a parte em torno dele; o
              osso é uma transformação rígida (sem deformação).
            </li>
            <li>
              Crie ossos e edite o esqueleto no modo <b className="text-ink">Repouso</b>. Gire e mova ossos
              no modo <b className="text-ink">Animação</b>: cada edição grava uma chave no quadro atual.
            </li>
            <li>
              Para criar um osso filho, comece o arrasto na ponta (ou na origem) do osso pai. Clique em um
              osso para selecioná-lo.
            </li>
            <li>
              O desenho permanece editável em qualquer etapa. Em camadas ligadas a ossos, edite a arte no
              modo Repouso para manter os pixels nítidos; no modo Animação o traço é ajustado à arte
              original pela transformação do osso.
            </li>
            <li>
              Quadro a quadro: ative "Quadro a quadro" na camada ativa; o desenho base vira o primeiro cel e
              cada quadro novo é copiado do anterior. O onion skin mostra o quadro anterior em 30%.
            </li>
          </ul>
        </div>

        <div>
          <Label className="mb-2">Arquivos e exportação</Label>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <b className="text-ink">Salvar</b> baixa um arquivo <code>.cflow.json</code> com documento,
              camadas, conteúdo raster (PNG embutido), pivôs, esqueleto, hierarquia, chaves, cels e
              configuração de animação. <b className="text-ink">Abrir</b> reabre exatamente esse estado.
              Nada é enviado para a nuvem: tudo fica no seu computador.
            </li>
            <li>
              Exportação: PNG do quadro atual, spritesheet (PNG + JSON com grade, retângulos e fps) ou
              sequência de quadros em .zip. Todas preservam a transparência e as dimensões do documento.
            </li>
            <li>
              Para Godot: importe o PNG da spritesheet como textura e use o JSON para montar o
              SpriteFrames/AnimatedSprite2D. O espaçamento entre sprites evita vazamento de pixels.
            </li>
          </ul>
        </div>

        <div>
          <Label className="mb-2">Limitações conhecidas deste MVP</Label>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Transformações rígidas: não há skinning, pesos, deformação de malha, IK ou simulação física.
            </li>
            <li>
              Um osso por camada; sem máscaras, modos de mesclagem ou efeitos avançados.
            </li>
            <li>
              Interpolação linear entre chaves; sem curvas de aceleração nem editor de curvas.
            </li>
            <li>
              Desenho em camada ligada a osso no modo Animação é ajustado à arte original; para pixels
              exatos, desenhe no modo Repouso.
            </li>
            <li>
              A seleção retangular atua no modo Repouso e não move pixels: ela separa, apaga ou cancela.
            </li>
            <li>Sem vetores, IA, plugins, colaboração, contas ou nuvem — fora do escopo por decisão.</li>
          </ul>
        </div>

        <Hint>
          <span className="flex gap-2 font-mono">
            <Info size={14} className="mt-0.5 shrink-0" />
            O arquivo de projeto é JSON com PNGs em base64: simples de inspecionar e versionar, mas pesado
            para documentos muito grandes.
          </span>
        </Hint>
      </div>
    </Overlay>
  );
}

export function Dialogs() {
  const app = useApp();
  if (app.dialog === "new") return <NewProjectDialog />;
  if (app.dialog === "help") return <HelpDialog />;
  return null;
}
