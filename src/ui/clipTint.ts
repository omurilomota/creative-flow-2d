/**
 * Cores dos clipes de ação: cada clipe recebe uma cor estável pelo índice na
 * linha do tempo (mesma cor na régua e no painel de animação).
 *
 * As classes são literais completos para o Tailwind não descartá-las no build.
 */

export interface ClipTint {
  /** Fundo + borda do bloco na régua. */
  bar: string;
  /** Bolinha/realce do item na lista. */
  dot: string;
  /** Texto legível sobre o fundo do bloco. */
  text: string;
}

const TINTS: ClipTint[] = [
  { bar: "bg-[#0b2b28] border-[#2dd4bf]", dot: "bg-[#2dd4bf]", text: "text-[#99f6e4]" },
  { bar: "bg-[#2b1c07] border-[#f97316]", dot: "bg-[#f97316]", text: "text-[#fdba74]" },
  { bar: "bg-[#0b1b33] border-[#3b82f6]", dot: "bg-[#3b82f6]", text: "text-[#93c5fd]" },
  { bar: "bg-[#1d1230] border-[#8b5cf6]", dot: "bg-[#8b5cf6]", text: "text-[#c4b5fd]" },
  { bar: "bg-[#2b0f14] border-[#f43f5e]", dot: "bg-[#f43f5e]", text: "text-[#fda4af]" },
  { bar: "bg-[#1a2408] border-[#84cc16]", dot: "bg-[#84cc16]", text: "text-[#bef264]" },
  { bar: "bg-[#2a2205] border-[#eab308]", dot: "bg-[#eab308]", text: "text-[#fde68a]" },
  { bar: "bg-[#0a1f2e] border-[#06b6d4]", dot: "bg-[#06b6d4]", text: "text-[#a5f3fc]" },
];

/** Cor estável de um clipe pelo índice (cicla se houver mais clipes que cores). */
export function clipTint(index: number): ClipTint {
  const i = ((index % TINTS.length) + TINTS.length) % TINTS.length;
  return TINTS[i];
}
