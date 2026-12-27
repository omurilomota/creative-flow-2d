import fs from "node:fs";
const p = process.argv[2];
let src = fs.readFileSync(p, "utf8");

const EDITS = [
  {
    label: "AppState interface",
    old: "  dismissedHints: string[];\n  past: Snapshot[];",
    neu: [
      "  dismissedHints: string[];",
      "  /** Tutorial guiado \"Artista Supremo\": 0 = não iniciado, 1-6 = passo ativo, 7 = concluído/pulado. */",
      "  tutorialStep: number;",
      "  tutorialEnabled: boolean;",
      "  tutorialCompleted: boolean;",
      "  past: Snapshot[];",
    ].join("\n"),
  },
  {
    label: "baseState defaults",
    old: "    dismissedHints: [],\n    past: [],",
    neu: [
      "    dismissedHints: [],",
      "    tutorialStep: 0,",
      "    tutorialEnabled: false,",
      "    tutorialCompleted: false,",
      "    past: [],",
    ].join("\n"),
  },
  {
    label: "bootstrap init",
    old: "function bootstrap(): AppState {\n  const st = baseState();\n  try {",
    neu: "function bootstrap(): AppState {\n  const st = baseState();\n  initTutorial(st);\n  try {",
  },
  {
    label: "tutorial section",
    old: "/* ---------------------------------------------------------------- view */",
    neu: `/* ------------------------------------------------ tutorial (Artista Supremo) */

export const TUTORIAL_STORAGE_KEY = "cflow_tutorial";

/** Passos do tutorial: 0 = não iniciado, 1-6 = passo ativo, 7 = concluído/pulado. */
export const TUTORIAL_MAX_STEP = 6;

/** Preferência do tutorial persistida em localStorage. */
interface TutorialPref {
  step?: number;
  enabled?: boolean;
  completed?: boolean;
}

function readTutorialPref(): TutorialPref | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object") return null;
    return {
      step: typeof p.step === "number" ? p.step : undefined,
      enabled: typeof p.enabled === "boolean" ? p.enabled : undefined,
      completed: p.completed === true,
    };
  } catch {
    return null;
  }
}

function writeTutorialPref(step: number, enabled: boolean, completed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify({ step, enabled, completed }));
  } catch {
    // storage indisponível: ignora
  }
}

function persistTutorial(): void {
  writeTutorialPref(s.tutorialStep, s.tutorialEnabled, s.tutorialCompleted);
}

/**
 * Aplica a preferência persistida do tutorial ao estado inicial.
 * - Tutorial completado/pulado: nunca reaparece (enabled=false, passo 7).
 * - Sem preferência salva (primeira execução): inicia automaticamente no passo 1.
 * - Preferência com enabled definido: mantém ela (resume no passo salvo se ativado).
 */
function initTutorial(st: AppState): void {
  const pref = readTutorialPref();
  const completed = pref?.completed === true;
  const enabledDefined = pref !== null && typeof pref.enabled === "boolean";
  if (completed) {
    st.tutorialEnabled = false;
    st.tutorialCompleted = true;
    st.tutorialStep = 7;
  } else if (!enabledDefined) {
    st.tutorialEnabled = true;
    st.tutorialStep = 1;
    st.tutorialCompleted = false;
  } else {
    const enabled = pref?.enabled === true;
    const step = pref?.step;
    st.tutorialEnabled = enabled;
    st.tutorialCompleted = false;
    st.tutorialStep =
      enabled && typeof step === "number" && step >= 1 && step <= TUTORIAL_MAX_STEP ? step : enabled ? 1 : 0;
  }
  writeTutorialPref(st.tutorialStep, st.tutorialEnabled, st.tutorialCompleted);
}

/** Inicia (ou reabre) o tutorial: passo 1. */
export function startTutorial(): void {
  s.tutorialEnabled = true;
  s.tutorialCompleted = false;
  s.tutorialStep = 1;
  persistTutorial();
  touch();
}

/** Avança o tutorial um passo; no último passo, conclui. */
export function nextTutorialStep(): void {
  if (s.tutorialStep < 1) {
    startTutorial();
    return;
  }
  if (s.tutorialStep >= TUTORIAL_MAX_STEP) {
    completeTutorial();
    return;
  }
  s.tutorialStep += 1;
  persistTutorial();
  touch();
}

/** Conclui o tutorial: marca como concluído e esconde. */
export function completeTutorial(): void {
  s.tutorialEnabled = false;
  s.tutorialCompleted = true;
  s.tutorialStep = 7;
  persistTutorial();
  touch();
}

/** Pula o tutorial: equivale a concluir (não reaparece automaticamente). */
export function skipTutorial(): void {
  s.tutorialEnabled = false;
  s.tutorialCompleted = true;
  s.tutorialStep = 7;
  persistTutorial();
  touch();
}

/** Desativa as dicas do tutorial (não marca como concluído). */
export function disableTutorial(): void {
  s.tutorialEnabled = false;
  persistTutorial();
  touch();
}

/* ---------------------------------------------------------------- view */`,
  },
];

for (const job of EDITS) {
  const count = src.split(job.old).length - 1;
  if (count !== 1) throw new Error(`anchor matched ${count} times (expected 1): ${job.label}`);
  src = src.split(job.old).join(job.neu);
}
fs.writeFileSync(p, src);
console.log("ok");
