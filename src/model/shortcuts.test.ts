import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  actionForToken,
  assignShortcut,
  describeShortcut,
  formatShortcut,
  normalizeKeyName,
  normalizeShortcutToken,
  sanitizeShortcuts,
  shortcutTokenFromEvent,
} from "./shortcuts";

describe("keyboard shortcuts", () => {
  it("has a default binding for every action (some may be unbound)", () => {
    for (const action of SHORTCUT_ACTIONS) {
      expect(typeof DEFAULT_SHORTCUTS[action]).toBe("string");
    }
    expect(DEFAULT_SHORTCUTS.brush).toBe("b");
    expect(DEFAULT_SHORTCUTS.pan).toBe("h");
    expect(DEFAULT_SHORTCUTS.save).toBe("ctrl+s");
  });

  it("normalises DOM key events into tokens", () => {
    expect(shortcutTokenFromEvent({ key: "b" })).toBe("b");
    expect(shortcutTokenFromEvent({ key: "B", shiftKey: true })).toBe("shift+b");
    expect(shortcutTokenFromEvent({ key: "s", ctrlKey: true })).toBe("ctrl+s");
    expect(shortcutTokenFromEvent({ key: "S", metaKey: true, shiftKey: true })).toBe("ctrl+shift+s");
    expect(shortcutTokenFromEvent({ key: " " })).toBe("space");
    expect(shortcutTokenFromEvent({ key: "ArrowLeft" })).toBe("left");
    // A modifier alone is not a shortcut.
    expect(shortcutTokenFromEvent({ key: "Shift", shiftKey: true })).toBeNull();
    expect(normalizeKeyName("Escape")).toBe("escape");
    expect(normalizeKeyName("Control")).toBeNull();
  });

  it("normalises hand-written tokens", () => {
    expect(normalizeShortcutToken("Ctrl + Shift + S")).toBe("ctrl+shift+s");
    expect(normalizeShortcutToken("CMD+Z")).toBe("ctrl+z");
    expect(normalizeShortcutToken("Space")).toBe("space");
    expect(normalizeShortcutToken("  ")).toBe("");
    expect(normalizeShortcutToken("shift+ctrl+alt+k")).toBe("ctrl+alt+shift+k");
  });

  it("formats tokens for the UI", () => {
    expect(formatShortcut("ctrl+shift+s")).toEqual(["Ctrl", "Shift", "S"]);
    expect(formatShortcut("space")).toEqual(["Espaço"]);
    expect(formatShortcut("left")).toEqual(["←"]);
    expect(formatShortcut("")).toEqual([]);
    expect(describeShortcut("ctrl+z")).toBe("Ctrl+Z");
    expect(describeShortcut("")).toBe("");
  });

  it("rebinds an action, freeing the old key and swapping conflicts", () => {
    // Move "pan" to M, which currently belongs to the magic wand.
    const map = assignShortcut(DEFAULT_SHORTCUTS, "pan", "m");
    expect(map.pan).toBe("m");
    expect(map.magicWand).toBe("h"); // takes pan's previous key
    expect(actionForToken(map, "m")).toBe("pan");
    expect(actionForToken(map, "h")).toBe("magicWand");

    // Rebinding to a free key leaves everyone else alone.
    const free = assignShortcut(DEFAULT_SHORTCUTS, "pan", "z");
    expect(free.pan).toBe("z");
    expect(free.magicWand).toBe("m");

    // Rebinding an unbound action gives the previous key away.
    const fromEmpty = assignShortcut(DEFAULT_SHORTCUTS, "line", "b");
    expect(fromEmpty.line).toBe("b");
    expect(fromEmpty.brush).toBe("");
  });

  it("removes bindings and ignores no-op assignments", () => {
    const cleared = assignShortcut(DEFAULT_SHORTCUTS, "brush", "");
    expect(cleared.brush).toBe("");
    expect(actionForToken(cleared, "b")).toBeNull();
    expect(assignShortcut(DEFAULT_SHORTCUTS, "brush", "b")).toEqual(DEFAULT_SHORTCUTS);
    expect(actionForToken(DEFAULT_SHORTCUTS, "")).toBeNull();
  });

  it("accepts the new binding for the example in the brief (M moves the canvas)", () => {
    const map = assignShortcut(DEFAULT_SHORTCUTS, "pan", "m");
    expect(actionForToken(map, shortcutTokenFromEvent({ key: "m" })!)).toBe("pan");
  });

  it("sanitises persisted maps, filling gaps and dropping duplicates", () => {
    expect(sanitizeShortcuts(null)).toEqual(DEFAULT_SHORTCUTS);
    expect(sanitizeShortcuts({ brush: 42 })).toEqual(DEFAULT_SHORTCUTS);

    const restored = sanitizeShortcuts({ brush: "p", pan: "p" });
    expect(restored.brush).toBe("p");
    expect(restored.pan).toBe(""); // duplicate removed
    expect(restored.pencil).toBe(DEFAULT_SHORTCUTS.pencil);

    const withExtras = sanitizeShortcuts({ brush: "q", unknown: "x" });
    expect(withExtras.brush).toBe("q");
    expect(Object.keys(withExtras).sort()).toEqual([...SHORTCUT_ACTIONS].sort());
  });
});
