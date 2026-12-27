import { afterEach, describe, expect, it, vi } from "vitest";
import type { Doc } from "../model/types";
import { FIGHT_RASTER, DEMO_RASTER, buildDemoDoc } from "../model/demo";
import { paintDemoRasters } from "./demoPaint";

/**
 * Os rasters do exemplo são pintados com Canvas 2D de verdade (só existe no
 * navegador). Aqui usamos um contexto falso que grava as chamadas: garante que
 * todos os desenhos rodam sem exceção e que nenhuma coordenada vira NaN —
 * o tipo de erro que o `tsc` não pega quando uma constante some.
 */
interface Call {
  op: string;
  args: unknown[];
}

class FakeContext {
  calls: Call[] = [];
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  lineCap = "butt";
  globalAlpha = 1;

  private record(op: string, ...args: unknown[]): void {
    this.calls.push({ op, args });
  }

  save() {
    this.record("save");
  }
  restore() {
    this.record("restore");
  }
  scale(x: number, y: number) {
    this.record("scale", x, y);
  }
  translate(x: number, y: number) {
    this.record("translate", x, y);
  }
  rotate(a: number) {
    this.record("rotate", a);
  }
  beginPath() {
    this.record("beginPath");
  }
  closePath() {
    this.record("closePath");
  }
  moveTo(x: number, y: number) {
    this.record("moveTo", x, y);
  }
  lineTo(x: number, y: number) {
    this.record("lineTo", x, y);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    this.record("quadraticCurveTo", cx, cy, x, y);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean) {
    this.record("arc", x, y, r, a0, a1, ccw);
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    this.record("arcTo", x1, y1, x2, y2, r);
  }
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number) {
    this.record("ellipse", x, y, rx, ry, rot, a0, a1);
  }
  fill() {
    this.record("fill", this.fillStyle);
  }
  stroke() {
    this.record("stroke", this.strokeStyle, this.lineWidth);
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.record("fillRect", x, y, w, h);
  }
  clip() {
    this.record("clip");
  }
  setLineDash(d: number[]) {
    this.record("setLineDash", d);
  }
}

interface FakeCanvas {
  width: number;
  height: number;
  ctx: FakeContext;
  getContext: (kind: string) => FakeContext | null;
}

function installFakeCanvas(): FakeContext[] {
  const contexts: FakeContext[] = [];
  vi.stubGlobal("document", {
    createElement: (tag: string) => {
      if (tag !== "canvas") throw new Error(`tag inesperada: ${tag}`);
      const ctx = new FakeContext();
      contexts.push(ctx);
      const canvas: FakeCanvas = {
        width: 0,
        height: 0,
        ctx,
        getContext: (kind: string) => (kind === "2d" ? ctx : null),
      };
      return canvas;
    },
  });
  return contexts;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function paint(variant: "fight" | "rigged"): { doc: Doc; contexts: FakeContext[] } {
  const contexts = installFakeCanvas();
  const doc = buildDemoDoc(variant);
  const rasters = new Map() as unknown as Parameters<typeof paintDemoRasters>[1];
  paintDemoRasters(doc, rasters);
  return { doc, contexts };
}

function numbersIn(calls: Call[]): number[] {
  const out: number[] = [];
  for (const call of calls) {
    for (const arg of call.args) {
      if (typeof arg === "number") out.push(arg);
    }
  }
  return out;
}

describe("procedural demo painting", () => {
  it("paints every raster the fight fighter references", () => {
    const { doc, contexts } = paint("fight");
    // Uma canvas por raster referenciado (todas as partes têm camada no documento).
    const referenced = new Set<string>();
    for (const layer of doc.layers) {
      if (layer.image) referenced.add(layer.image);
      for (const id of Object.values(layer.cels)) if (id) referenced.add(id);
    }
    expect(contexts).toHaveLength(referenced.size);
    expect(referenced.size).toBe(Object.values(FIGHT_RASTER).length);
    // Todas as partes detalhadas do lutador estão ligadas (nada sobrando de fora).
    for (const id of Object.values(FIGHT_RASTER)) expect(referenced.has(id)).toBe(true);
  });

  it("gives every fight part its own paint pass with real geometry", () => {
    const contexts = installFakeCanvas();
    const doc = buildDemoDoc("fight");
    const rasters = new Map() as unknown as Parameters<typeof paintDemoRasters>[1];
    paintDemoRasters(doc, rasters);

    // Cada raster recebe um `scale` seguido de desenho (path/fill/ellipse).
    expect(contexts.length).toBe(Object.values(FIGHT_RASTER).length);
    for (const ctx of contexts) {
      const ops = ctx.calls.map((c) => c.op);
      expect(ops).toContain("scale");
      expect(ops.some((op) => ["fill", "stroke", "fillRect"].includes(op))).toBe(true);
      // Cabeça/olhos/boca desenham curvas; nada pode ser NaN.
      for (const n of numbersIn(ctx.calls)) expect(Number.isFinite(n)).toBe(true);
    }
  });

  it("paints the mascot parts and the exploded sheet as before", () => {
    const contexts = installFakeCanvas();
    const doc = buildDemoDoc("rigged");
    const rasters = new Map() as unknown as Parameters<typeof paintDemoRasters>[1];
    paintDemoRasters(doc, rasters);
    // 6 partes + a folha explodida (só é pintada se algum documento a usa).
    expect(contexts.length).toBe(Object.values(DEMO_RASTER).length - 1);
    for (const ctx of contexts) {
      for (const n of numbersIn(ctx.calls)) expect(Number.isFinite(n)).toBe(true);
    }
  });

  it("skips rasters no layer references", () => {
    const contexts = installFakeCanvas();
    const doc = buildDemoDoc("parts");
    const rasters = new Map() as unknown as Parameters<typeof paintDemoRasters>[1];
    paintDemoRasters(doc, rasters);
    // Variante "parts" usa apenas a folha explodida.
    expect(contexts).toHaveLength(1);
  });
});
