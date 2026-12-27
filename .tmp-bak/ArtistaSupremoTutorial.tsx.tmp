/**
 * Lógica textual do tutorial "Artista Supremo": 6 passos guiando o fluxo
 * desenhar → separar → pivô → ossos → animar → exportar.
 *
 * Módulo puro (sem React): passos e textos em português.
 * O passo 0 = não iniciado, 1–6 = passo ativo, 7 = concluído/pulado.
 */

export interface TutorialStepDef {
  /** 1–6 */
  step: number;
  title: string;
  body: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    step: 1,
    title: "Desenhar",
    body: "Vamos começar desenhando algo no canvas. Use o pincel (B) ou lápis (L).",
  },
  {
    step: 2,
    title: "Separar",
    body: "Agora separe uma parte com a seleção (S) e clique em 'Separar em nova camada'.",
  },
  {
    step: 3,
    title: "Pivô",
    body: "Defina o pivô no ponto de articulação (J). Clique onde o braço articula com o corpo.",
  },
  {
    step: 4,
    title: "Ossos",
    body: "Crie um osso no pivô (K). Arraste do ombro até a ponta do braço.",
  },
  {
    step: 5,
    title: "Animar",
    body: "Vá para Animação e gire o osso para criar sua primeira pose.",
  },
  {
    step: 6,
    title: "Exportar",
    body: "Export para Godot quando estiver satisfeito. Seu personagem está pronto!",
  },
];

export const TUTORIAL_STEP_COUNT = TUTORIAL_STEPS.length;

/** Retorna a definição do passo ativo; passos fora do intervalo usam o resumo final. */
export function tutorialStepDef(step: number): TutorialStepDef {
  return (
    TUTORIAL_STEPS.find((s) => s.step === step) ?? {
      step: Math.max(1, Math.min(TUTORIAL_STEP_COUNT, step)),
      title: "Pronto!",
      body: "Export para Godot quando estiver satisfeito. Seu personagem está pronto!",
    }
  );
}
