/**
 * Guided flow: step definitions, completion status and contextual hints.
 * Pure module: hints are derived from document state, never from timers.
 */
import type { Doc } from "./types";
import { animatedFrames, celFrameList, celModeOf, findBone, layersWithArt } from "./document";
import type { EditMode } from "./renderPlan";

export type StepId = "art" | "layers" | "parts" | "rig" | "anim" | "export";
export type ToolId =
  | "select"
  | "brush"
  | "pencil"
  | "eraser"
  | "bone"
  | "pivot"
  | "pan"
  | "circle"
  | "rect"
  | "line"
  | "floodFill"
  | "colorPicker"
  | "magicWand"
  | "moveLayer"
  | "rotateLayer";

export const STEP_ORDER: StepId[] = ["art", "layers", "parts", "rig", "anim", "export"];

export const STEP_LABEL: Record<StepId, string> = {
  art: "Arte",
  layers: "Camadas",
  parts: "Partes",
  rig: "Esqueleto",
  anim: "Animação",
  export: "Exportar",
};

export const STEP_TAGLINE: Record<StepId, string> = {
  art: "Crie ou importe a arte",
  layers: "Organize e separe as partes",
  parts: "Marque as partes e defina os pivôs",
  rig: "Crie ossos e vincule as partes",
  anim: "Crie poses, reproduza e desenhe quadros",
  export: "PNG, spritesheet ou sequência",
};

export function defaultToolForStep(step: StepId): ToolId {
  switch (step) {
    case "art":
      return "brush";
    case "layers":
      return "select";
    case "parts":
      return "pivot";
    case "rig":
    case "anim":
      return "bone";
    case "export":
      return "pan";
  }
}

export function defaultModeForStep(step: StepId): EditMode {
  return step === "anim" || step === "export" ? "anim" : "rest";
}

export interface FlowStatus {
  art: boolean;
  layers: boolean;
  parts: boolean;
  rig: boolean;
  anim: boolean;
  export: boolean;
}

export function getFlowStatus(doc: Doc): FlowStatus {
  const artLayers = layersWithArt(doc);
  const parts = doc.layers.filter((l) => l.isPart);
  const hasArt = artLayers.length > 0;
  const allPivots = parts.length > 0 && parts.every((p) => p.pivot !== null);
  const allBound =
    parts.length > 0 && parts.every((p) => p.boneId !== null && findBone(doc, p.boneId) !== undefined);
  const animDone =
    animatedFrames(doc).length >= 3 || doc.layers.some((l) => celFrameList(l).length >= 3);
  return {
    art: hasArt,
    layers: parts.length > 0,
    parts: allPivots,
    rig: doc.bones.length > 0 && allBound,
    anim: animDone,
    export: false,
  };
}

export function jointForPartName(name: string): string {
  const n = name.toLowerCase();
  if (/cabe[cç]a|rosto|face/.test(n)) return "pescoço";
  if (/antebra[cç]o|cotovelo/.test(n)) return "cotovelo";
  if (/bra[cç]o|m[aã]o|ombro/.test(n)) return "ombro";
  if (/perna|p[eé]|coxa|joelho/.test(n)) return "quadril";
  if (/tronco|corpo|bacia|quadril/.test(n)) return "quadril";
  return "ponto de articulação";
}

export type HintActionKind =
  | "tool"
  | "step"
  | "mode"
  | "separate"
  | "bone-at-pivot"
  | "onion"
  | "new-layer"
  | "select-layer";
export interface HintAction {
  label: string;
  kind: HintActionKind;
  payload?: string;
}

export interface Hint {
  key: string;
  text: string;
  actions: HintAction[];
}

export interface HintContext {
  step: StepId;
  mode: EditMode;
  frame: number;
  activeLayerId: string | null;
  hasSelection: boolean;
  onion: boolean;
}

export function getHint(ctx: HintContext, doc: Doc): Hint | null {
  const parts = doc.layers.filter((l) => l.isPart);
  const artLayers = layersWithArt(doc);
  const active = ctx.activeLayerId ? doc.layers.find((l) => l.id === ctx.activeLayerId) : undefined;

  switch (ctx.step) {
    case "art": {
      if (artLayers.length === 0) {
        return {
          key: "art-empty",
          text: "Comece pelo desenho: escolha o pincel (B) e desenhe a primeira parte na tela.",
          actions: [{ label: "Usar pincel", kind: "tool", payload: "brush" }],
        };
      }
      if (doc.layers.length === 1) {
        return {
          key: "art-single",
          text: "Você pode desenhar cada parte (cabeça, tronco, braços, pernas) em uma camada separada — assim elas poderão se mover de forma independente.",
          actions: [{ label: "Nova camada", kind: "new-layer" }],
        };
      }
      return null;
    }

    case "layers": {
      if (ctx.hasSelection) {
        return {
          key: "layers-selection",
          text: "Seleção pronta. Separe-a em uma nova camada para tratá-la como uma parte independente do personagem.",
          actions: [{ label: "Separar em nova camada", kind: "separate" }],
        };
      }
      if (doc.layers.length === 1 && artLayers.length === 1) {
        return {
          key: "layers-one",
          text: "A arte inteira está em uma única camada. Use a Seleção (S), arraste um retângulo ao redor de uma parte e separe-a.",
          actions: [{ label: "Usar seleção", kind: "tool", payload: "select" }],
        };
      }
      if (parts.length === 0) {
        return {
          key: "layers-no-parts",
          text: "Marque como parte as camadas que devem se mover por conta própria.",
          actions: [{ label: "Ir para Partes", kind: "step", payload: "parts" }],
        };
      }
      return null;
    }

    case "parts": {
      if (parts.length === 0) {
        return {
          key: "parts-none",
          text: "Marque as camadas que são partes do personagem (cabeça, tronco, braços, pernas). Uma parte pode ser movida por um osso.",
          actions: [{ label: "Ir para Camadas", kind: "step", payload: "layers" }],
        };
      }
      const noPivot = parts.find((p) => p.pivot === null);
      if (noPivot) {
        return {
          key: `parts-pivot-${noPivot.id}`,
          text: `Defina um pivô no ${jointForPartName(noPivot.name)} de “${noPivot.name}” antes de criar o movimento.`,
          actions: [
            ...(ctx.activeLayerId !== noPivot.id
              ? [{ label: "Selecionar camada", kind: "select-layer" as const, payload: noPivot.id }]
              : []),
            { label: "Definir pivô", kind: "tool", payload: "pivot" },
          ],
        };
      }
      const unbound = parts.find((p) => p.boneId === null || !findBone(doc, p.boneId));
      if (doc.bones.length === 0) {
        return {
          key: "parts-ready",
          text: "Seu personagem está pronto para receber um esqueleto. Crie um osso em cada pivô.",
          actions: [{ label: "Ir para Esqueleto", kind: "step", payload: "rig" }],
        };
      }
      if (unbound) {
        return {
          key: `parts-unbound-${unbound.id}`,
          text: `A parte “${unbound.name}” ainda não segue nenhum osso. Crie um osso no pivô dela para movimentá-la.`,
          actions: [
            { label: "Selecionar camada", kind: "select-layer", payload: unbound.id },
            { label: "Criar osso no pivô", kind: "bone-at-pivot" },
          ],
        };
      }
      return {
        key: "parts-bound",
        text: "Todas as partes já têm pivô e osso. Vá para a Animação e crie as poses.",
        actions: [{ label: "Ir para Animação", kind: "step", payload: "anim" }],
      };
    }

    case "rig": {
      if (parts.length === 0) {
        return {
          key: "rig-no-parts",
          text: "Antes do esqueleto, marque as camadas como partes e defina os pivôs.",
          actions: [{ label: "Ir para Partes", kind: "step", payload: "parts" }],
        };
      }
      const unbound = parts.find((p) => p.boneId === null || !findBone(doc, p.boneId));
      if (ctx.mode !== "rest" && (doc.bones.length === 0 || unbound)) {
        return {
          key: "rig-need-rest",
          text: "Criar e ajustar ossos acontece no modo Repouso. Volte ao repouso para continuar.",
          actions: [{ label: "Ir para Repouso", kind: "mode", payload: "rest" }],
        };
      }
      if (doc.bones.length === 0) {
        return {
          key: "rig-first-bone",
          text: "Crie o primeiro osso: com a ferramenta Osso (K), arraste do ponto de articulação até a ponta.",
          actions: [{ label: "Usar ferramenta Osso", kind: "tool", payload: "bone" }],
        };
      }
      if (unbound) {
        const actions: HintAction[] = [];
        if (unbound.pivot === null) actions.push({ label: "Definir pivô", kind: "tool", payload: "pivot" });
        else actions.push({ label: "Criar osso no pivô", kind: "bone-at-pivot" });
        actions.unshift({ label: "Selecionar camada", kind: "select-layer", payload: unbound.id });
        return {
          key: `rig-unbound-${unbound.id}`,
          text: `“${unbound.name}” ainda não segue nenhum osso — ela ficaria parada enquanto o tronco se move.`,
          actions,
        };
      }
      return {
        key: "rig-ready-for-anim",
        text: "Esqueleto pronto. Agora crie as poses: cada osso pode ser girado no quadro atual.",
        actions: [{ label: "Ir para Animação", kind: "step", payload: "anim" }],
      };
    }

    case "anim": {
      if (ctx.mode === "rest") {
        return {
          key: "anim-need-anim-mode",
          text: "Você está no modo Repouso. Alterne para Animação e gire um osso no quadro atual para criar a primeira pose.",
          actions: [{ label: "Modo Animação", kind: "mode", payload: "anim" }],
        };
      }
      const hasCels = doc.layers.some((l) => celModeOf(l));
      const keyFrames = animatedFrames(doc);
      if (doc.bones.length === 0 && !hasCels) {
        return {
          key: "anim-no-bones",
          text: "Ainda não há ossos nem desenho quadro a quadro. Você pode animar a arte ativando “Quadro a quadro” na camada ativa, ou voltar e criar um esqueleto.",
          actions: [{ label: "Ir para Esqueleto", kind: "step", payload: "rig" }],
        };
      }
      if (doc.bones.length > 0 && keyFrames.length < 3) {
        const n = keyFrames.length;
        return {
          key: `anim-poses-${n}`,
          text:
            n === 0
              ? "Crie a primeira pose: gire um osso, ou arraste a origem dele para mover. A chave é gravada neste quadro."
              : `Você já tem ${n} ${n === 1 ? "pose" : "poses"} com chave. Mova o playhead, gire os ossos e crie pelo menos 3 poses.`,
          actions: [],
        };
      }
      if (active && celModeOf(active) && ctx.frame > 0 && !ctx.onion) {
        return {
          key: "anim-onion",
          text: "Ative o onion skin para enxergar o desenho do quadro anterior.",
          actions: [{ label: "Ligar onion", kind: "onion" }],
        };
      }
      return null;
    }

    case "export": {
      const hasMotion =
        animatedFrames(doc).length >= 2 || doc.layers.some((l) => celFrameList(l).length >= 2);
      if (!hasMotion) {
        return {
          key: "export-static",
          text: "A animação ainda não tem movimento. Você pode exportar um PNG do quadro atual ou voltar e criar poses.",
          actions: [{ label: "Ir para Animação", kind: "step", payload: "anim" }],
        };
      }
      return null;
    }
  }
}
