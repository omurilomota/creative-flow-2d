import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SHORTCUTS,
  assignShortcut,
} from "../model/shortcuts";

/**
 * O store é um singleton (bootstrap roda no import), mas os helpers de nome de
 * arquivo e os setters de atalho são puros o bastante para testar em Node.
 */
import { projectFileName, resetShortcuts, setShortcut, shortcutFor, stripProjectExtension } from "./store";

function freshShortcuts(): void {
  resetShortcuts();
}

afterEach(() => {
  freshShortcuts();
});

describe("project file names", () => {
  it("strips known project extensions", () => {
    expect(stripProjectExtension("Lutador Teste.cflow.json")).toBe("Lutador Teste");
    expect(stripProjectExtension("lutador.JSON")).toBe("lutador");
    expect(stripProjectExtension("pacote.cflow.zip")).toBe("pacote");
    expect(stripProjectExtension("  herói  ")).toBe("herói");
    expect(stripProjectExtension("")).toBe("");
  });

  it("builds sanitised file names for both formats", () => {
    expect(projectFileName("Lutador Teste", "json")).toBe("lutador_teste.cflow.json");
    expect(projectFileName("Lutador Teste", "zip")).toBe("lutador_teste.cflow.zip");
    // Não duplica a extensão digitada pelo usuário.
    expect(projectFileName("herói.cflow.json", "json")).toBe("heroi.cflow.json");
    expect(projectFileName("herói.zip", "zip")).toBe("heroi.cflow.zip");
    // Nome vazio cai para o nome do documento atual ("Sem título").
    expect(projectFileName("   ", "json")).toBe("sem_titulo.cflow.json");
  });
});

describe("shortcut store", () => {
  it("rebinds shortcuts and persists the swap in the live state", () => {
    expect(shortcutFor("pan")).toBe(DEFAULT_SHORTCUTS.pan);
    setShortcut("pan", "m");
    expect(shortcutFor("pan")).toBe("m");
    // A varinha mágica herdou o H do pan (troca, não duplicata).
    expect(shortcutFor("magicWand")).toBe("h");
    expect(assignShortcut(DEFAULT_SHORTCUTS, "pan", "m").magicWand).toBe("h");
  });

  it("restores every default", () => {
    setShortcut("brush", "z");
    expect(shortcutFor("brush")).toBe("z");
    resetShortcuts();
    expect(shortcutFor("brush")).toBe(DEFAULT_SHORTCUTS.brush);
    for (const [action, token] of Object.entries(DEFAULT_SHORTCUTS)) {
      expect(shortcutFor(action as keyof typeof DEFAULT_SHORTCUTS)).toBe(token);
    }
  });
});
