import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bone,
  ClipboardPaste,
  Copy,
  Crosshair,
  Diamond,
  Download,
  Film,
  Image as ImageIcon,
  Info,
  Layers,
  Plus,
  Puzzle,
  RotateCcw,
  Scissors,
  SquareDashed,
  Trash2,
} from "lucide-react";
import { cn } from "../utils/cn";
import {
  addCelAtFrame,
  applyDocSize,
  bindToBone,
  boneHasKeyNow,
  bonePoseNow,
  clearSelection,
  clearSelectionPixels,
  copyPose,
  createBoneAtPivot,
  deleteBone,
  enableCelMode,
  exportCurrentPng,
  exportGodotZip,
  exportSequence,
  exportSheet,
  getState,
  hasPoseClipboard,
  importImageFile,
  pastePose,
  recordCurrentPose,
  reanchorBoneToPivot,
  renameBone,
  renameLayer,
  renameProject,
  reparentBone,
  removeAllCels,
  removeKeyAtFrame,
  renderTrimmedSheet,
  resolveExportCfg,
  selectBone,
  selectLayer,
  separateSelection,
  setBoneLength,
  setBonePoseChannel,
  setBoneRestAngleDeg,
  setDuration,
  setExportCfg,
  setFps,
  setFrame,
  setKeyEasing,
  setLayerPart,
  setLoop,
  setMode,
  setTool,
  toggleOnion,
  useApp,
  type ExportKind,
} from "../store/store";
import * as D from "../model/document";
import { LIMITS, type Bone as BoneType, type Doc, type Layer } from "../model/types";
import { angleOf, apply, degToRad, radToDeg, worldMatrices } from "../model/transform";
import { getFlowStatus, jointForPartName, STEP_LABEL, STEP_TAGLINE } from "../model/flow";
import type { SheetLayout } from "../model/exportPlan";
import { Btn, Divider, Hint, IconBtn, Kbd, Label, NumField, Panel, Seg, TextField, Toggle } from "./kit";
import { LayersPanel } from "./LayersPanel";
import { renderFrameToCanvas, renderSheetToCanvas } from "../render/render";

const PART_NAMES = ["Cabeça", "Tronco", "Braço esquerdo", "Braço direito", "Perna esquerda", "Perna direita"];

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-2 border-dashed border-edge px-4 py-5 text-center text-[12px] leading-relaxed text-muted font-mono">
      {children}
    </p>
  );
}

/* ------------------------------------------------------------- 1. arte */

function ArtPanel() {
  const app = useApp();
  const [size, setSize] = useState({ w: app.doc.width, h: app.doc.height });
  useEffect(() => {
    setSize({ w: app.doc.width, h: app.doc.height });
  }, [app.doc.width, app.doc.height]);
  const valid =
    Number.isFinite(size.w) &&
    Number.isFinite(size.h) &&
    size.w >= LIMITS.minSize &&
    size.w <= LIMITS.maxSize &&
    size.h >= LIMITS.minSize &&
    size.h <= LIMITS.maxSize;
  const changed = size.w !== app.doc.width || size.h !== app.doc.height;

  return (
    <>
      <Panel title="Documento" icon={<ImageIcon size={13} />}>
        <label className="block space-y-1">
          <Label>Nome do projeto</Label>
          <TextField value={app.doc.name} onChange={renameProject} title="Nome usado nos arquivos exportados" />
        </label>
        <div className="space-y-1">
          <Label>Tamanho da arte (px)</Label>
          <div className="flex items-center gap-1.5">
            <NumField
              label="Largura"
              value={size.w}
              min={LIMITS.minSize}
              max={LIMITS.maxSize}
              className="flex-1"
              title="Largura do documento"
              onChange={(v) => setSize((p) => ({ ...p, w: Math.round(v) }))}
            />
            <NumField
              label="Altura"
              value={size.h}
              min={LIMITS.minSize}
              max={LIMITS.maxSize}
              className="flex-1"
              title="Altura do documento"
              onChange={(v) => setSize((p) => ({ ...p, h: Math.round(v) }))}
            />
            <Btn
              variant="outline"
              disabled={!changed || !valid}
              onClick={() => applyDocSize(size.w, size.h)}
              title="Aplicar o novo tamanho (mantém a arte ancorada no canto superior esquerdo)"
            >
              Aplicar
            </Btn>
          </div>
          <p className="text-[10.5px] leading-relaxed text-dim font-mono">
            Redimensionar pode cortar a arte nas bordas. Ctrl+Z desfaz.
          </p>
        </div>
        <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-none border-2 border-edge2 px-2.5 text-[11px] font-mono uppercase text-dim transition-colors hover:bg-[#0a0a0a]">
          <ImageIcon size={14} />
          Importar PNG como camada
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
      </Panel>

      <Panel title="Desenho" icon={<Activity size={13} />}>
        <Hint>
          <span className="font-mono">
            <b className="text-ink">Pincel (B)</b> para traços suaves, <b className="text-ink">Lápis (L)</b>{" "}
            para pixels nítidos e <b className="text-ink">Borracha (E)</b> para apagar. O fundo é
            transparente.
          </span>
        </Hint>
        <Hint>
          <span className="font-mono">
            Desenhe cada parte do personagem em uma <b className="text-ink">camada separada</b> — ou
            desenhe tudo junto e separe depois com a seleção retangular.
          </span>
        </Hint>
        <Hint>
          <span className="font-mono">
            Roda do mouse = zoom no cursor. <b className="text-ink">Mover a tela (H)</b> ou botão do meio do
            mouse = arrastar a tela. <Kbd>F</Kbd> ajusta à tela.
          </span>
        </Hint>
      </Panel>
    </>
  );
}

/* ---------------------------------------------------------- 2. camadas */

function LayersStepPanel() {
  const app = useApp();
  const layer = D.findLayer(app.doc, app.activeLayerId);

  return (
    <>
      <Panel title="Seleção retangular" icon={<SquareDashed size={13} />}>
        {app.selection ? (
          <>
            <div className="flex items-center justify-between text-[11px] text-muted font-mono">
              <span>Retângulo selecionado</span>
              <span className="text-ink tabular-nums font-mono">
                {app.selection.w}×{app.selection.h} px
              </span>
            </div>
            <Btn variant="solid" className="w-full" onClick={separateSelection}>
              <Scissors size={14} />
              Separar em nova camada
            </Btn>
            <div className="flex gap-1.5">
              <Btn variant="outline" className="flex-1" onClick={clearSelectionPixels}>
                Apagar pixels
              </Btn>
              <Btn variant="ghost" className="flex-1" onClick={clearSelection}>
                Cancelar seleção
              </Btn>
            </div>
            <p className="text-[10.5px] leading-relaxed text-dim font-mono">
              A parte é recortada da camada {layer ? `“${layer.name}”` : "ativa"} para uma nova camada, já
              marcada como parte. O desenho original é preservado: Ctrl+Z desfaz.
            </p>
          </>
        ) : (
          <>
            <Hint>
              <span className="font-mono">
                Escolha <b className="text-ink">Seleção (S)</b> e arraste um retângulo ao redor de uma parte
                na tela. Depois clique em “Separar em nova camada”.
              </span>
            </Hint>
            <Btn variant="outline" className="w-full" onClick={() => setTool("select")}>
              <SquareDashed size={14} />
              Usar seleção retangular <Kbd>S</Kbd>
            </Btn>
          </>
        )}
      </Panel>

      <Panel title="Camada ativa" icon={<Layers size={13} />}>
        {layer ? (
          <>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[12px] text-ink font-mono">{layer.name}</span>
              {layer.isPart && (
                <span className="shrink-0 rounded-none border-2 border-accent2 text-accent2 px-1.5 py-0.5 text-[9px] font-mono uppercase">
                  parte
                </span>
              )}
            </div>
            <Btn variant="outline" className="w-full" onClick={() => setLayerPart(layer.id, !layer.isPart)}>
              <Puzzle size={13} />
              {layer.isPart ? "É uma parte do personagem" : "Marcar como parte do personagem"}
            </Btn>
            <div className="space-y-1">
              <Label>Nome rápido (renomeia e marca como parte)</Label>
              <div className="flex flex-wrap gap-1">
                {PART_NAMES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="chip"
                    onClick={() => {
                      renameLayer(layer.id, n);
                      setLayerPart(layer.id, true);
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <EmptyNote>Nenhuma camada selecionada. Escolha uma no painel Camadas abaixo.</EmptyNote>
        )}
      </Panel>

      <Panel title="Organização" icon={<Info size={15} />}>
        <Hint>
          <span className="font-mono">
            No painel <b className="text-ink">Camadas</b> abaixo: olho exibe/oculta, cadeado bloqueia, duplo
            clique renomeia, setas reordenam. Camadas de baixo ficam atrás.
          </span>
        </Hint>
        <Hint>
          <span className="font-mono">
            O PNG importado entra como uma nova camada centralizada, na posição original dos pixels.
          </span>
        </Hint>
      </Panel>
    </>
  );
}

/* ------------------------------------------------------------ 3. partes */

function PartRow({
  layer,
  active,
  hasBone,
  boneName,
}: {
  layer: Layer;
  active: boolean;
  hasBone: boolean;
  boneName?: string;
}) {
  return (
    <div
      className={cn(
        "border-2 border-edge p-2 transition-colors",
        active ? "border-accent bg-[#1a1a1a]" : "border-transparent hover:bg-[#0a0a0a]",
      )}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          title={layer.isPart ? "Desmarcar como parte" : "Marcar como parte"}
          onClick={() => setLayerPart(layer.id, !layer.isPart)}
          className={cn(
            "grid h-6 w-6 shrink-0 place-items-center rounded-none border-2 border-edge text-dim hover:bg-[#0a0a0a] hover:text-ink",
            layer.isPart ? "border-accent2 text-accent2" : "border-edge text-dim",
          )}
        >
          <Puzzle size={13} />
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left text-[11px] font-mono text-ink hover:text-accent"
          title="Selecionar camada"
          onClick={() => selectLayer(layer.id)}
        >
          {layer.name}
        </button>
        <span
          className={cn(
            "shrink-0 rounded-none border-2 px-1.5 py-0.5 text-[9px] font-mono uppercase",
            layer.pivot ? "border-accent2 text-accent2" : "border-edge text-dim",
          )}
        >
          {layer.pivot ? "pivô" : "sem pivô"}
        </span>
        <span
          className={cn(
            "shrink-0 rounded-none border-2 px-1.5 py-0.5 text-[9px] font-mono uppercase",
            hasBone ? "border-accent text-accent" : "border-edge text-dim",
          )}
        >
          {hasBone ? "osso" : "sem osso"}
        </span>
      </div>
      {layer.isPart && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <button
            type="button"
            className="chip"
            onClick={() => {
              selectLayer(layer.id);
              setTool("pivot");
            }}
            title="Selecione a camada e clique no ponto de articulação"
          >
            <Crosshair size={12} />
            {layer.pivot ? "Ajustar pivô" : `Definir pivô no ${jointForPartName(layer.name)}`}
          </button>
          {layer.pivot && !hasBone && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                createBoneAtPivot(layer.id);
              }}
              title="Cria um osso com origem no pivô e vincula esta parte"
            >
              <Bone size={12} />
              Criar osso no pivô
            </button>
          )}
          {layer.pivot && hasBone && (
            <button
              type="button"
              className="chip"
              onClick={() => reanchorBoneToPivot(layer.id)}
              title="Mover a origem do osso vinculado para o pivô atual"
            >
              <RotateCcw size={12} />
              Reancorar osso
            </button>
          )}
          {hasBone && <span className="text-[10.5px] text-dim font-mono">→ {boneName}</span>}
        </div>
      )}
    </div>
  );
}

function PartsPanel() {
  const app = useApp();
  const doc = app.doc;
  const parts = doc.layers.filter((l) => l.isPart);
  const withPivot = parts.filter((p) => p.pivot).length;
  const withBone = parts.filter((p) => p.boneId && D.findBone(doc, p.boneId)).length;

  return (
    <>
      <Panel
        title="Partes do personagem"
        icon={<Puzzle size={13} />}
        right={
          <span className="text-[11px] text-dim tabular-nums font-mono">
            {withPivot}/{parts.length} pivôs · {withBone}/{parts.length} ossos
          </span>
        }
      >
        {doc.layers.length === 0 ? (
          <EmptyNote>Sem camadas. Crie ou importe uma arte na etapa Arte.</EmptyNote>
        ) : (
          <div className="space-y-1">
            {[...doc.layers].reverse().map((layer) => (
              <PartRow
                key={layer.id}
                layer={layer}
                active={layer.id === app.activeLayerId}
                hasBone={Boolean(layer.boneId && D.findBone(doc, layer.boneId))}
                boneName={D.findBone(doc, layer.boneId)?.name}
              />
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Como preparar" icon={<Info size={13} />}>
        <Hint>
          <span className="font-mono">
            Cada parte precisa de um <b className="text-ink">pivô</b> no ponto em que ela articula (ombro,
            quadril, pescoço). Escolha a ferramenta <b className="text-ink">Pivô (J)</b>, selecione a camada
            e clique no ponto.
          </span>
        </Hint>
        <Hint>
          <span className="font-mono">
            O osso criado no pivô gira a parte em torno dele. As partes continuam editáveis: volte à Arte
            quando quiser — pivô, osso e animação são mantidos.
          </span>
        </Hint>
        <Hint>
          <span className="font-mono">
            <b className="text-ink">Ainda unido?</b> Se uma parte está desenhada junto com o tronco, use a
            etapa Camadas para recortá-la com a seleção retangular.
          </span>
        </Hint>
      </Panel>
    </>
  );
}

/* --------------------------------------------------------- 4. esqueleto */

function flattenBones(bones: BoneType[]): { bone: BoneType; depth: number }[] {
  const out: { bone: BoneType; depth: number }[] = [];
  const seen = new Set<string>();
  const byParent = new Map<string | null, BoneType[]>();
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

function boneOriginText(doc: Doc, boneId: string): string {
  const world = worldMatrices(doc.bones).get(boneId);
  if (!world) return "—";
  const p = apply(world, { x: 0, y: 0 });
  return `${Math.round(p.x)}, ${Math.round(p.y)}`;
}

function boneRestAngleDeg(doc: Doc, boneId: string): number {
  const world = worldMatrices(doc.bones).get(boneId);
  return world ? radToDeg(angleOf(world)) : 0;
}

function RigPanel() {
  const app = useApp();
  const doc = app.doc;
  const rows = flattenBones(doc.bones);
  const selected = D.findBone(doc, app.activeBoneId);
  const parts = doc.layers.filter((l) => l.isPart);
  const unbound = parts.filter((p) => !p.boneId || !D.findBone(doc, p.boneId));

  return (
    <>
      <Panel title="Hierarquia de ossos" icon={<Layers size={13} />}>
        {app.mode !== "rest" ? (
          <Hint tone="warn">
            <span className="flex-1 font-mono">
              Você está no modo Animação. Para criar, mover ou redefinir ossos, volte ao{" "}
              <b className="text-ink">modo Repouso</b>.
            </span>
            <Btn variant="outline" onClick={() => setMode("rest")}>
              Repouso
            </Btn>
          </Hint>
        ) : (
          <Hint>
            <span className="font-mono">
              Com a ferramenta <b className="text-ink">Osso (K)</b>, arraste do ponto de articulação até a
              ponta. Comece o arrasto na ponta de um osso existente para criar um filho.
            </span>
          </Hint>
        )}
        {rows.length === 0 ? (
          <EmptyNote>Nenhum osso ainda. Crie um osso no tronco: ele será a raiz do esqueleto.</EmptyNote>
        ) : (
          <div className="space-y-0.5">
            {rows.map(({ bone, depth }) => {
              const isSel = bone.id === app.activeBoneId;
              const count = D.boundLayersOf(doc, bone.id).length;
              return (
                <div key={bone.id} className="flex items-center gap-0.5" style={{ paddingLeft: depth * 11 }}>
                  <button
                    type="button"
                    onClick={() => selectBone(bone.id)}
                    className={cn(
                      "focus-ring flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-none border-2 border-edge px-1.5 text-left text-[12px] font-mono transition-colors",
                      isSel ? "border-accent bg-[#0a0a0a] text-ink" : "text-muted hover:bg-[#0a0a0a] hover:text-ink hover:border-edge2",
                    )}
                  >
                    <Bone size={12} className={cn("shrink-0", isSel ? "text-accent" : "text-accent2")} />
                    <span className="truncate">{bone.name}</span>
                    {count > 0 && (
                      <span
                        className="ml-auto shrink-0 rounded-none border-2 border-edge bg-[#1a1a1a] px-1 text-[9.5px] font-mono text-dim"
                        title={`${count} camada(s) vinculada(s)`}
                      >
                        {count} cam.
                      </span>
                    )}
                  </button>
                  <IconBtn
                    title="Remover osso (filhos são reconectados ao pai)"
                    onClick={() => deleteBone(bone.id)}
                    className="hover:text-danger"
                  >
                    <Trash2 size={12} />
                  </IconBtn>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {selected && (
        <Panel title="Osso selecionado" icon={<Bone size={13} />}>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-[11px] text-dim font-mono">Nome</span>
            <TextField value={selected.name} onChange={(v) => renameBone(selected.id, v)} />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-[11px] text-dim font-mono">Pai</span>
            <select
              value={selected.parentId ?? ""}
              onChange={(e) => reparentBone(selected.id, e.target.value || null)}
              title="Osso pai na hierarquia (a posição de repouso é mantida)"
              className="h-8 min-w-0 flex-1 rounded-none border-2 border-edge bg-bg px-2 text-[11px] font-mono outline-none focus:border-accent"
            >
              <option value="">— nenhum (raiz) —</option>
              {doc.bones
                .filter((b) => b.id !== selected.id && !D.isDescendant(doc.bones, b.id, selected.id))
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <NumField
              label="Compr."
              value={selected.length}
              min={4}
              max={LIMITS.maxSize}
              onChange={(v) => setBoneLength(selected.id, v)}
              title="Comprimento do osso (unidades locais)"
              suffix="px"
            />
            <NumField
              label="Ângulo"
              value={boneRestAngleDeg(doc, selected.id)}
              onChange={(v) => setBoneRestAngleDeg(selected.id, v)}
              title="Ângulo do osso na pose de repouso (graus, espaço do documento)"
              suffix="°"
              digits={0}
            />
          </div>
          <p className="text-[10.5px] leading-relaxed text-dim font-mono">
            Origem no repouso: ({boneOriginText(doc, selected.id)}) px · Camadas vinculadas:{" "}
            {D.boundLayersOf(doc, selected.id).length === 0
              ? "nenhuma"
              : D.boundLayersOf(doc, selected.id)
                  .map((l) => l.name)
                  .join(", ")}
          </p>
          <Btn variant="outline" className="w-full" onClick={() => deleteBone(selected.id)}>
            <Trash2 size={13} />
            Remover osso
          </Btn>
        </Panel>
      )}

      <Panel title="Vínculos das partes" icon={<Puzzle size={13} />}>
        {parts.length === 0 ? (
          <EmptyNote>
            Nenhuma parte marcada. Marque as camadas na etapa <b className="text-ink">Partes</b>.
          </EmptyNote>
        ) : unbound.length === 0 ? (
          <Hint>
            <span className="font-mono">Todas as partes seguem um osso. Gire um osso no modo Animação para ver o resultado.</span>
          </Hint>
        ) : (
          <div className="space-y-1.5">
            {unbound.map((layer) => (
              <div key={layer.id} className="border-2 border-accent bg-[#0d0a00] p-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-[11.5px] font-mono text-ink hover:text-accent"
                    onClick={() => selectLayer(layer.id)}
                    title="Selecionar camada"
                  >
                    {layer.name}
                  </button>
                  <span className="shrink-0 rounded-none border-2 border-accent text-accent px-1 py-0.5 text-[9.5px] font-mono uppercase">
                    sem osso
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1">
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) bindToBone(layer.id, e.target.value);
                    }}
                    title="Vincular esta parte a um osso existente"
                    className="h-7 min-w-0 flex-1 rounded-none border-2 border-edge bg-bg px-1.5 text-[11.5px] font-mono outline-none focus:border-accent"
                  >
                    <option value="">— escolher osso —</option>
                    {doc.bones.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  {layer.pivot && (
                    <button
                      type="button"
                      className="chip"
                      onClick={() => createBoneAtPivot(layer.id)}
                      title="Cria um osso com origem no pivô desta parte e vincula"
                    >
                      <Bone size={12} />
                      Criar no pivô
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

/* --------------------------------------------------------- 5. animação */

function AnimPanel() {
  const app = useApp();
  const doc = app.doc;
  const bone = D.findBone(doc, app.activeBoneId);
  const layer = D.findLayer(doc, app.activeLayerId);
  const pose = bone ? bonePoseNow(bone.id) : null;
  const hasKey = bone ? boneHasKeyNow(bone.id) : false;
  const keyFrames = D.animatedFrames(doc);
  const celMode = layer ? D.celModeOf(layer) : false;
  const track = bone ? doc.anim.tracks.find((t) => t.boneId === bone.id) : undefined;
  const keyEasing = bone ? (D.getKeyAt(track, app.frame)?.easing ?? "linear") : "linear";

  return (
    <>
      <Panel
        title="Poses dos ossos"
        icon={<Bone size={13} />}
        right={<span className="text-[10.5px] text-dim tabular-nums font-mono">{keyFrames.length} quadros com chave</span>}
      >
        {app.mode !== "anim" ? (
          <>
            <Hint>
              <span className="font-mono">
                As poses são editadas no modo <b className="text-ink">Animação</b>. No Repouso você ajusta a
                arte e o esqueleto.
              </span>
            </Hint>
            <Btn variant="solid" className="w-full" onClick={() => setMode("anim")}>
              <Film size={14} />
              Editar animação (quadro {app.frame})
            </Btn>
          </>
        ) : !bone || !pose ? (
          <EmptyNote>
            {doc.bones.length === 0
              ? "Sem ossos: crie o esqueleto na etapa Esqueleto ou anime quadro a quadro abaixo."
              : "Selecione um osso na tela ou na lista para editar a pose do quadro atual."}
          </EmptyNote>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-[12px]">
                <Bone size={13} className="shrink-0 text-accent" />
                <span className="truncate text-ink font-mono">{bone.name}</span>
                <span className="shrink-0 text-dim font-mono">· quadro {app.frame}</span>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-none border-2 px-1.5 py-0.5 text-[9px] font-mono uppercase",
                  hasKey ? "border-accent2 text-accent2" : "border-edge text-dim",
                )}
              >
                {hasKey ? "com chave" : "interpolado"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <NumField
                label="X"
                value={pose.dx}
                digits={2}
                suffix="px"
                onChange={(v) => setBonePoseChannel(bone.id, "dx", v)}
                title="Deslocamento X da pose (relativo ao repouso)"
              />
              <NumField
                label="Y"
                value={pose.dy}
                digits={2}
                suffix="px"
                onChange={(v) => setBonePoseChannel(bone.id, "dy", v)}
                title="Deslocamento Y da pose"
              />
              <NumField
                label="Rot"
                value={radToDeg(pose.rotation)}
                digits={1}
                suffix="°"
                onChange={(v) => setBonePoseChannel(bone.id, "rotation", degToRad(v))}
                title="Rotação da pose em graus"
              />
              <NumField
                label="Ex"
                value={pose.scaleX}
                digits={2}
                step={0.05}
                onChange={(v) => setBonePoseChannel(bone.id, "scaleX", Math.max(0.05, v))}
                title="Escala no eixo do osso (comprimento)"
              />
              <NumField
                label="Ey"
                value={pose.scaleY}
                digits={2}
                step={0.05}
                onChange={(v) => setBonePoseChannel(bone.id, "scaleY", Math.max(0.05, v))}
                title="Escala perpendicular ao osso"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] text-dim font-mono">Easing</span>
              <Seg
                className="flex-1"
                value={keyEasing}
                onChange={(v) => setKeyEasing(bone.id, app.frame, v)}
                options={[
                  { value: "linear", label: "Linear" },
                  { value: "ease-in", label: "Entrada" },
                  { value: "ease-out", label: "Saída" },
                  { value: "ease-in-out", label: "Entrada/saída" },
                  { value: "step", label: "Degrau" },
                ]}
              />
            </div>
            <div className="flex gap-1.5">
              <Btn
                variant="solid"
                className="flex-1"
                onClick={recordCurrentPose}
                title="Grava a pose atual como chave neste quadro"
              >
                <Diamond size={13} />
                Gravar pose
              </Btn>
              <Btn
                variant="outline"
                onClick={() => removeKeyAtFrame(bone.id)}
                disabled={!hasKey}
                title="Remover a chave deste osso neste quadro"
              >
                <Trash2 size={13} />
              </Btn>
            </div>
            <Hint>
              <span className="font-mono">
                Arrastar um osso na tela grava a chave automaticamente neste quadro. Mova o playhead, gire
                outros ossos e crie novas poses.
              </span>
            </Hint>
          </>
        )}
      </Panel>

      <Panel title="Duplicar poses" icon={<Copy size={13} />}>
        <div className="flex gap-1.5">
          <Btn variant="outline" className="flex-1" onClick={copyPose}>
            <Copy size={13} />
            Copiar pose
          </Btn>
          <Btn variant="outline" className="flex-1" onClick={pastePose} disabled={!hasPoseClipboard()}>
            <ClipboardPaste size={13} />
            Colar no quadro
          </Btn>
        </div>
        <p className="text-[10.5px] leading-relaxed text-dim font-mono">
          Copiar pose captura todos os ossos com chave no quadro atual; colar grava essa pose no quadro
          atual. Use para repetir poses ou segurar o movimento.
        </p>
      </Panel>

      <Panel
        title="Quadro a quadro (cels)"
        icon={<Film size={13} />}
        right={layer ? <span className="max-w-[130px] truncate text-[10.5px] text-dim font-mono">{layer.name}</span> : undefined}
      >
        {!layer ? (
          <EmptyNote>Selecione uma camada.</EmptyNote>
        ) : celMode ? (
          <>
            <div className="flex gap-1.5">
              <Btn variant="solid" className="flex-1" onClick={() => addCelAtFrame(app.frame)}>
                <Plus size={13} />
                Novo cel no quadro {app.frame}
              </Btn>
              <Btn
                variant="outline"
                onClick={removeAllCels}
                title="Remover todos os cels desta camada (o desenho base volta a aparecer)"
              >
                <Trash2 size={13} />
              </Btn>
            </div>
            <div className="flex flex-wrap gap-1">
              {D.celFrameList(layer).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFrame(f)}
                  title={`Ir para o cel do quadro ${f}`}
                  className={cn(
                    "h-7 min-w-7 rounded-none border-2 border-edge px-1.5 text-[11px] font-mono tabular-nums transition-colors",
                    f === app.frame
                      ? "border-accent bg-accent text-[#050505]"
                      : "border-transparent text-muted hover:text-ink hover:border-edge2",
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
            <Toggle
              checked={app.onion}
              onChange={() => toggleOnion()}
              label={<span className="font-mono">Onion skin do quadro anterior</span>}
              title="Mostra o desenho do quadro anterior com 30% de opacidade"
            />
            <Hint>
              <span className="font-mono">
                Desenhe com o pincel (B) no quadro atual: o cel é criado automaticamente como cópia do
                anterior. O desenho base nunca é apagado.
              </span>
            </Hint>
          </>
        ) : (
          <>
            <Hint>
              <span className="font-mono">
                Anime esta camada sem ossos, desenhando cada quadro. O desenho base vira o primeiro cel e
                continua preservado.
              </span>
            </Hint>
            <Btn variant="outline" className="w-full" onClick={enableCelMode}>
              <Film size={13} />
              Ativar quadro a quadro
            </Btn>
          </>
        )}
      </Panel>

      <Panel title="Configuração da animação" icon={<Activity size={13} />}>
        <div className="grid grid-cols-3 gap-1.5">
          <NumField label="FPS" value={doc.anim.fps} min={LIMITS.minFps} max={LIMITS.maxFps} onChange={setFps} title="Quadros por segundo" />
          <NumField
            label="Dur."
            value={doc.anim.duration}
            min={LIMITS.minDuration}
            max={LIMITS.maxDuration}
            suffix="q"
            onChange={setDuration}
            title="Duração em quadros; o último quadro é a duração − 1"
          />
          <Toggle checked={doc.anim.loop} onChange={setLoop} label="Loop" title="Repetir a animação ao chegar ao fim" />
        </div>
        <p className="text-[10.5px] leading-relaxed text-dim font-mono">
          Diminuir a duração remove as chaves que ficam depois do novo último quadro (Ctrl+Z desfaz).
        </p>
      </Panel>
    </>
  );
}

/* ---------------------------------------------------------- 6. exportar */

function ExportPanel() {
  const app = useApp();
  const doc = app.doc;
  const cfg = app.exportCfg;
  const kind = cfg.kind;
  const resolved = resolveExportCfg();
  const [info, setInfo] = useState<{
    w: number;
    h: number;
    fw: number;
    fh: number;
    frames: number;
    cols: number;
    rows: number;
    name: string;
  } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      const box = boxRef.current;
      if (!canvas || !box) return;
      try {
        const st = getState();
        const d = st.doc;
        let src: HTMLCanvasElement;
        let meta: {
          w: number;
          h: number;
          fw: number;
          fh: number;
          frames: number;
          cols: number;
          rows: number;
          name: string;
        };
        if (kind === "sheet" || kind === "godot") {
          let r: { canvas: HTMLCanvasElement; layout: SheetLayout };
          if (cfg.trim) {
            r = renderTrimmedSheet(d, st.rasters, {
              columns: resolved.columns,
              padding: resolved.padding,
              scale: resolved.scale,
            });
          } else {
            r = renderSheetToCanvas(d, st.rasters, {
              columns: resolved.columns,
              padding: resolved.padding,
              scale: resolved.scale,
            });
          }
          src = r.canvas;
          meta = {
            w: r.layout.sheetW,
            h: r.layout.sheetH,
            fw: r.layout.frameW,
            fh: r.layout.frameH,
            frames: r.layout.placements.length,
            cols: r.layout.cols,
            rows: r.layout.rows,
            name: "Spritesheet (Godot)",
          };
        } else {
          src = renderFrameToCanvas(d, st.rasters, st.frame, { scale: resolved.scale });
          meta = {
            w: src.width,
            h: src.height,
            fw: src.width,
            fh: src.height,
            frames: 1,
            cols: 1,
            rows: 1,
            name: `PNG do quadro ${st.frame}`,
          };
        }
        const availW = Math.max(140, box.clientWidth - 16);
        const fit = Math.min(availW / src.width, 240 / src.height, 1);
        const dw = Math.max(1, Math.round(src.width * fit));
        const dh = Math.max(1, Math.round(src.height * fit));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.style.width = `${dw}px`;
        canvas.style.height = `${dh}px`;
        canvas.width = Math.round(dw * dpr);
        canvas.height = Math.round(dh * dpr);
        const pctx = canvas.getContext("2d");
        if (!pctx) return;
        pctx.imageSmoothingEnabled = true;
        pctx.clearRect(0, 0, canvas.width, canvas.height);
        pctx.drawImage(src, 0, 0, canvas.width, canvas.height);
        setInfo(meta);
      } catch {
        setInfo(null);
      }
    }, 70);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [app.rev, kind, resolved.columns, resolved.padding, resolved.scale]);

  return (
    <>
      <Panel title="Exportar" icon={<Download size={13} />}>
        <Seg
          value={kind}
          onChange={(v) => setExportCfg({ kind: v as ExportKind })}
          options={[
            { value: "sheet", label: "Spritesheet" },
            { value: "png", label: "PNG do quadro" },
            { value: "sequence", label: "Sequência .zip" },
            { value: "godot", label: "Godot (zip)" },
          ]}
        />
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-[11px] text-dim font-mono">Escala</span>
          <Seg
            className="flex-1"
            value={String(cfg.scale)}
            onChange={(v) => setExportCfg({ scale: Number(v) })}
            options={[
              { value: "0.5", label: "0,5×" },
              { value: "1", label: "1×" },
              { value: "2", label: "2×" },
            ]}
          />
        </div>
        {kind === "sheet" && (
          <>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] text-dim font-mono">Colunas</span>
              <NumField
                className="flex-1"
                value={cfg.columnsAuto ? resolved.columns : cfg.columns}
                min={1}
                max={Math.max(1, doc.anim.duration)}
                disabled={cfg.columnsAuto}
                onChange={(v) => setExportCfg({ columns: Math.max(1, Math.round(v)), columnsAuto: false })}
                title="Número de colunas da spritesheet"
              />
              <Toggle
                checked={cfg.columnsAuto}
                onChange={(v) => setExportCfg({ columnsAuto: v, columns: v ? cfg.columns : resolved.columns })}
                label="Auto"
                title="Calcular as colunas automaticamente (grade quadrada)"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] text-dim font-mono">Espaço</span>
              <NumField
                className="flex-1"
                value={cfg.padding}
                min={0}
                max={64}
                suffix="px"
                onChange={(v) => setExportCfg({ padding: Math.max(0, Math.min(64, Math.round(v))) })}
                title="Espaçamento entre sprites (evita vazamento de pixels no motor)"
              />
            </div>
          </>
        )}
        {(kind === "sheet" || kind === "godot") && (
          <div className="flex items-center gap-2">
            <Toggle
              checked={cfg.trim}
              onChange={(v) => setExportCfg({ trim: v })}
              label="Trim automático"
              title="Corta cada frame ao conteúdo não-transparente antes de montar a grade"
            />
          </div>
        )}

        <div
          ref={boxRef}
          className="checker flex min-h-[130px] items-center justify-center overflow-hidden rounded-none border-2 border-edge2 p-2"
        >
          <canvas ref={canvasRef} className="rounded-none" />
        </div>

        {info && (
          <div className="space-y-0.5 text-[11px] leading-relaxed text-muted font-mono">
            <div>
              <b className="text-ink">{info.name}</b> · {info.w}×{info.h} px · PNG com transparência
            </div>
            {(kind === "sheet" || kind === "godot") && (
              <div>
                {info.frames} quadros · {info.cols}×{info.rows} células · {info.fw}×{info.fh}{" "}
                px por quadro · espaçamento {resolved.padding} px
              </div>
            )}
            {kind === "godot" && (
              <div>
                Pacote Godot: PNG + JSON + GDScript em um único .zip.
              </div>
            )}
            {kind === "png" && (
              <div>
                Quadro {app.frame} da animação, na escala {resolved.scale}×
              </div>
            )}
            {kind === "sequence" && (
              <div>
                {doc.anim.duration} arquivos PNG (frame_0000.png…) compactados em um .zip
              </div>
            )}
          </div>
        )}

        <Divider />

        <div className="space-y-1.5">
          <Btn
            variant={kind === "sheet" ? "solid" : "outline"}
            className="w-full"
            onClick={() => void exportSheet()}
          >
            <Download size={14} />
            Exportar spritesheet + JSON
          </Btn>
          <Btn
            variant={kind === "png" ? "solid" : "outline"}
            className="w-full"
            onClick={() => void exportCurrentPng()}
          >
            <Download size={14} />
            Exportar PNG do quadro {app.frame}
          </Btn>
          <Btn
            variant={kind === "sequence" ? "solid" : "outline"}
            className="w-full"
            onClick={() => void exportSequence()}
          >
            <Download size={14} />
            Exportar sequência (.zip)
          </Btn>
          <Btn
            variant={kind === "godot" ? "solid" : "outline"}
            className="w-full"
            onClick={() => void exportGodotZip()}
          >
            <Download size={14} />
            Exportar para Godot (.zip)
          </Btn>
        </div>

        <Hint>
          <span className="font-mono">
            <b className="text-ink">Godot:</b> use o PNG como textura e o JSON (grade, retângulos e fps)
            para montar o SpriteFrames/AnimatedSprite2D. A exportação sempre usa a animação completa (modo
            Animação), com fundo transparente e as dimensões do documento.
          </span>
        </Hint>
        <Hint>
          <span className="font-mono">
            O spritesheet tem {doc.anim.duration} quadros. Para reduzir o tamanho, exporte em 0,5×, ative
            o “Trim automático” ou aumente o espaçamento para evitar vazamento entre células.
          </span>
        </Hint>
      </Panel>
    </>
  );
}

/* -------------------------------------------------------------- painel */

export function RightPanel() {
  const app = useApp();
  const status = getFlowStatus(app.doc);

  return (
    <aside className="flex w-[322px] shrink-0 flex-col border-l border-2 border-edge bg-panel">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b border-2 border-edge bg-bg px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] font-mono font-semibold text-ink">{STEP_LABEL[app.step]}</div>
            <div className="flex items-center gap-1">
              {(["art", "layers", "parts", "rig", "anim"] as const).map((id) => (
                <span
                  key={id}
                  title={`${STEP_LABEL[id]}${status[id] ? " — concluído" : ""}`}
                  className={cn("h-1.5 w-1.5 rounded-none", status[id] ? "bg-accent" : "bg-edge")}
                />
              ))}
            </div>
          </div>
          <div className="text-[11px] text-muted font-mono">{STEP_TAGLINE[app.step]}</div>
        </div>
        {app.step === "art" && <ArtPanel />}
        {app.step === "layers" && <LayersStepPanel />}
        {app.step === "parts" && <PartsPanel />}
        {app.step === "rig" && <RigPanel />}
        {app.step === "anim" && <AnimPanel />}
        {app.step === "export" && <ExportPanel />}
      </div>
      <LayersPanel />
    </aside>
  );
}
