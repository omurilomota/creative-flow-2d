/**
 * Atalhos de teclado configuráveis (módulo puro, sem React).
 *
 * Um atalho é guardado como um "token" normalizado em minúsculas, com
 * modificadores em ordem fixa e separados por "+":
 *
 *   "b"            → tecla B
 *   "ctrl+shift+s" → Ctrl + Shift + S
 *   "space"        → barra de espaço
 *   "left"         → seta para a esquerda
 *   ""             → ação sem atalho
 */

export type ShortcutAction =
  | "select"
  | "brush"
  | "pencil"
  | "eraser"
  | "circle"
  | "rect"
  | "line"
  | "floodFill"
  | "colorPicker"
  | "magicWand"
  | "bone"
  | "pivot"
  | "pan"
  | "moveLayer"
  | "rotateLayer"
  | "fitView"
  | "playPause"
  | "save"
  | "saveAs"
  | "undo"
  | "redo";

export type ShortcutGroup = "Ferramentas" | "Comandos";

export interface ShortcutDef {
  action: ShortcutAction;
  label: string;
  group: ShortcutGroup;
}

export interface ShortcutLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export type ShortcutMap = Record<ShortcutAction, string>;

/** Ordem de exibição na tela de atalhos. */
export const SHORTCUT_DEFS: ShortcutDef[] = [
  { action: "select", label: "Seleção retangular", group: "Ferramentas" },
  { action: "brush", label: "Pincel", group: "Ferramentas" },
  { action: "pencil", label: "Lápis pixel-perfect", group: "Ferramentas" },
  { action: "eraser", label: "Borracha", group: "Ferramentas" },
  { action: "circle", label: "Círculo / elipse", group: "Ferramentas" },
  { action: "rect", label: "Retângulo", group: "Ferramentas" },
  { action: "line", label: "Linha reta", group: "Ferramentas" },
  { action: "floodFill", label: "Balde de tinta", group: "Ferramentas" },
  { action: "colorPicker", label: "Conta-gotas", group: "Ferramentas" },
  { action: "magicWand", label: "Varinha mágica", group: "Ferramentas" },
  { action: "bone", label: "Ossos", group: "Ferramentas" },
  { action: "pivot", label: "Pivô da parte", group: "Ferramentas" },
  { action: "pan", label: "Mover a tela", group: "Ferramentas" },
  { action: "moveLayer", label: "Mover camada", group: "Ferramentas" },
  { action: "rotateLayer", label: "Rotacionar camada", group: "Ferramentas" },
  { action: "fitView", label: "Ajustar à tela", group: "Comandos" },
  { action: "playPause", label: "Reproduzir / pausar", group: "Comandos" },
  { action: "save", label: "Salvar", group: "Comandos" },
  { action: "saveAs", label: "Salvar como", group: "Comandos" },
  { action: "undo", label: "Desfazer", group: "Comandos" },
  { action: "redo", label: "Refazer", group: "Comandos" },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  select: "s",
  brush: "b",
  pencil: "l",
  eraser: "e",
  circle: "c",
  rect: "r",
  line: "",
  floodFill: "g",
  colorPicker: "i",
  magicWand: "m",
  bone: "k",
  pivot: "j",
  pan: "h",
  // "m" e "r" já estão em uso (varinha mágica / retângulo), então usam teclas não conflitantes.
  moveLayer: "v",
  rotateLayer: "o",
  fitView: "f",
  playPause: "space",
  save: "ctrl+s",
  saveAs: "ctrl+shift+s",
  undo: "ctrl+z",
  redo: "ctrl+shift+z",
};

export const SHORTCUT_ACTIONS: ShortcutAction[] = SHORTCUT_DEFS.map((d) => d.action);

const MODIFIERS = ["ctrl", "alt", "shift"] as const;
type Modifier = (typeof MODIFIERS)[number];

const SPECIAL_KEYS: Record<string, string> = {
  " ": "space",
  spacebar: "space",
  arrowleft: "left",
  arrowright: "right",
  arrowup: "up",
  arrowdown: "down",
  escape: "escape",
  esc: "escape",
  enter: "enter",
  tab: "tab",
  backspace: "backspace",
  delete: "delete",
  home: "home",
  end: "end",
  pageup: "pageup",
  pagedown: "pagedown",
};

const MODIFIER_KEY_NAMES = new Set(["control", "meta", "shift", "alt", "altgraph", "capslock", "os"]);

/** Converte `key` do evento DOM no nome canônico da tecla, ou null se for só um modificador. */
export function normalizeKeyName(key: string): string | null {
  if (!key) return null;
  const lower = key.toLowerCase();
  if (MODIFIER_KEY_NAMES.has(lower)) return null;
  const special = SPECIAL_KEYS[lower];
  if (special) return special;
  if (lower.length === 1) return lower;
  // teclas nomeadas (f1, audio volume, etc.) ficam como estão
  return lower;
}

/**
 * Token normalizado de um evento de teclado, pronto para ser comparado com a
 * tabela de atalhos. Devolve null para eventos sem tecla útil (só modificador).
 */
export function shortcutTokenFromEvent(e: ShortcutLike): string | null {
  const key = normalizeKeyName(e.key);
  if (!key) return null;
  const mods: Modifier[] = [];
  if (e.ctrlKey || e.metaKey) mods.push("ctrl");
  if (e.altKey) mods.push("alt");
  if (e.shiftKey) mods.push("shift");
  return [...mods, key].join("+");
}

/** Normaliza um token escrito à mão ("Ctrl + Shift + S" → "ctrl+shift+s"). */
export function normalizeShortcutToken(raw: string): string {
  const parts = raw
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return "";
  const mods = new Set<Modifier>();
  let key = "";
  for (const part of parts) {
    const mod = part === "control" || part === "meta" || part === "cmd" ? "ctrl" : part;
    if ((MODIFIERS as readonly string[]).includes(mod)) {
      mods.add(mod as Modifier);
      continue;
    }
    const named = SPECIAL_KEYS[part] ?? part;
    key = named;
  }
  if (!key) return "";
  return [...MODIFIERS.filter((m) => mods.has(m)), key].join("+");
}

/** Partes legíveis de um atalho, para exibir em botões e listas. */
export function formatShortcut(token: string): string[] {
  if (!token) return [];
  const parts = token.split("+");
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1);
  const prettyMods = mods.map((m) => (m === "ctrl" ? "Ctrl" : m === "alt" ? "Alt" : "Shift"));
  return [...prettyMods, prettyKey(key)];
}

function prettyKey(key: string): string {
  switch (key) {
    case "space":
      return "Espaço";
    case "left":
      return "←";
    case "right":
      return "→";
    case "up":
      return "↑";
    case "down":
      return "↓";
    case "escape":
      return "Esc";
    case "enter":
      return "Enter";
    case "backspace":
      return "Backspace";
    case "delete":
      return "Del";
    case "pageup":
      return "PgUp";
    case "pagedown":
      return "PgDn";
    default:
      return key.length === 1 ? key.toUpperCase() : key.toUpperCase();
  }
}

/** Texto único do atalho ("Ctrl+S", "Espaço") para usar em `title`. */
export function describeShortcut(token: string): string {
  return formatShortcut(token).join("+");
}

/**
 * Atribui `token` à ação. Se o atalho já pertencia a outra ação, as duas
 * trocam de tecla (assim nenhum atalho fica duplicado ou vazio sem querer).
 * Token vazio remove o atalho da ação.
 */
export function assignShortcut(map: ShortcutMap, action: ShortcutAction, token: string): ShortcutMap {
  const clean = normalizeShortcutToken(token);
  const next: ShortcutMap = { ...map };
  const previous = next[action] ?? "";
  if (clean === previous) return next;
  next[action] = clean;
  if (!clean) return next;
  for (const other of SHORTCUT_ACTIONS) {
    if (other === action) continue;
    if (next[other] === clean) next[other] = previous;
  }
  return next;
}

/** Ação que responde a um token, ou null. */
export function actionForToken(map: ShortcutMap, token: string): ShortcutAction | null {
  if (!token) return null;
  for (const action of SHORTCUT_ACTIONS) {
    if (map[action] === token) return action;
  }
  return null;
}

/** Atalhos salvos → mapa completo (ignora lixo e completa o que faltar com o padrão). */
export function sanitizeShortcuts(raw: unknown): ShortcutMap {
  const out: ShortcutMap = { ...DEFAULT_SHORTCUTS };
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  const rec = raw as Record<string, unknown>;
  for (const action of SHORTCUT_ACTIONS) {
    const value = rec[action];
    if (typeof value !== "string") continue;
    out[action] = normalizeShortcutToken(value);
  }
  // Remove duplicatas mantendo a primeira ação da lista (a ordem é estável).
  const seen = new Set<string>();
  for (const action of SHORTCUT_ACTIONS) {
    const token = out[action];
    if (!token) continue;
    if (seen.has(token)) out[action] = "";
    else seen.add(token);
  }
  return out;
}

/** Rótulo humano de uma ação de atalho. */
export function shortcutLabelFor(action: ShortcutAction): string {
  return SHORTCUT_DEFS.find((d) => d.action === action)?.label ?? action;
}
