// Quick debug: test exportGodotZipData through the store shim
import { createCanvas as nodeCreateCanvas } from "canvas";

if (typeof globalThis.document === "undefined") {
  globalThis.document = {
    createElement: (tag) => tag === "canvas" ? nodeCreateCanvas(1, 1) : (() => { throw new Error("no"); })(),
    body: { appendChild: () => {} },
  };
}
if (typeof globalThis.window === "undefined") globalThis.window = globalThis;
if (typeof globalThis.localStorage === "undefined") {
  const ls = new Map();
  globalThis.localStorage = {
    getItem: (k) => ls.get(k) ?? null,
    setItem: (k, v) => ls.set(k, v),
    removeItem: (k) => ls.delete(k),
    clear: () => ls.clear(),
    get length() { return ls.size; },
    key: () => null,
  };
}
if (typeof globalThis.requestAnimationFrame === "undefined") globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 16);
if (typeof globalThis.cancelAnimationFrame === "undefined") globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

import { getState, exportGodotZipData, newProject } from "./src/store/store.ts";

// Create a project with a layer
newProject(64, 64, "TestProjeto");
const state = getState();
console.log("Store state:", JSON.stringify({
  name: state.doc.name,
  layers: state.doc.layers.length,
  bones: state.doc.bones.length,
  rasters: state.rasters.size,
  frame: state.frame,
  fps: state.doc.anim.fps,
  duration: state.doc.anim.duration,
}));

console.log("\nTesting exportGodotZipData...");
try {
  const zip = await exportGodotZipData();
  if (!zip) {
    console.log("exportGodotZipData returned null");
  } else {
    console.log("exportGodotZipData success, size:", zip.length, "first 4 bytes:", zip.toString("ascii", 0, 4));
  }
} catch (err) {
  console.error("exportGodotZipData failed:", err.message);
  console.error(err.stack);
}
