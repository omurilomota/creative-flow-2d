/**
 * Ponto de entrada da API REST do Creative Flow 2D.
 *
 * Configura mínimos shims de DOM para que o store (que depende de APIs de
 * navegador: document.createElement, localStorage, requestAnimationFrame,
 * etc.) possa ser importado e usado em um processo Node puro.
 *
 * Uso:
 *   npx tsx src/api/index.ts
 *   # ou compile e rode:
 *   node dist/api/index.js
 *
 * O servidor escuta na porta 3001 por padrão (variável PORT).
 */
import { createCanvas as nodeCreateCanvas } from "canvas";

// ------------------------------------------------------------------ DOM shims

// document.createElement("canvas") é usado por src/render/raster.ts no bootstrap do store.
if (typeof globalThis.document === "undefined") {
  (globalThis as unknown as { document?: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === "canvas") return nodeCreateCanvas(1, 1);
      throw new Error(`createElement("${tag}") não é suportado no servidor da API.`);
    },
    body: { appendChild: () => undefined },
  } as unknown as Document;
}

// window é consultado pelo store (toast, autossave, etc.).
if (typeof globalThis.window === "undefined") {
  (globalThis as unknown as { window?: unknown }).window = globalThis;
}

// localStorage é usado pelo autossave e atalhos (guardado por typeof window).
if (typeof (globalThis as unknown as { localStorage?: unknown }).localStorage === "undefined") {
  const ls = new Map<string, string>();
  (globalThis as unknown as { localStorage?: Storage }).localStorage = {
    getItem: (key: string) => ls.get(key) ?? null,
    setItem: (key: string, value: string) => {
      ls.set(key, value);
    },
    removeItem: (key: string) => {
      ls.delete(key);
    },
    clear: () => {
      ls.clear();
    },
    get length(): number {
      return ls.size;
    },
    key: (_index: number) => null,
  } as unknown as Storage;
}

if (typeof globalThis.requestAnimationFrame === "undefined") {
  (globalThis as unknown as { requestAnimationFrame?: unknown }).requestAnimationFrame = (
    cb: () => void,
  ) => setTimeout(cb, 16);
}

if (typeof globalThis.cancelAnimationFrame === "undefined") {
  (globalThis as unknown as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = (id: number) => {
    clearTimeout(id);
  };
}

// ------------------------------------------------------------------ server

import { app } from "./server";

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "0.0.0.0";

const server = app.listen(port, host, () => {
  // eslint-disable-next-line no-console
  console.log(`[creative-flow-api] ouvindo em http://${host}:${port}`);
  // eslint-disable-next-line no-console
  console.log(`[creative-flow-api] endpoints: GET /api/project/state, GET /api/rasters, POST /api/export/godot, POST /api/import/png, POST /api/animate`);
});

process.on("SIGTERM", () => {
  server.close(() => {
    // eslint-disable-next-line no-console
    console.log("[creative-flow-api] servidor encerrado.");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  server.close(() => {
    // eslint-disable-next-line no-console
    console.log("[creative-flow-api] servidor encerrado.");
    process.exit(0);
  });
});

export { app };
