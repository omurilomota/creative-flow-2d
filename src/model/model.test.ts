import { describe, expect, it } from "vitest";
import {
  IDENTITY,
  angleOf,
  apply,
  decompose,
  degToRad,
  docToLocal,
  followerDeltas,
  invert,
  isIdentity,
  localAngle,
  mul,
  poseAtFrame,
  rotateMat,
  sampleTrack,
  scaleMat,
  worldMatrices,
  type Mat,
} from "./transform";
import type { Bone, Doc, Key, Pose } from "./types";
import { ZERO_POSE } from "./types";
import {
  activeRasterOf,
  addClip,
  animatedFrames,
  applyPose,
  bindLayer,
  capturePose,
  celFrameList,
  celModeOf,
  collectRasterIds,
  createDoc,
  findBone,
  getClip,
  getClipAtFrame,
  getKeyAt,
  getTrack,
  normalizeClip,
  normalizeClips,
  removeClip,
  insertLayer,
  layerIndex,
  markPart,
  moveLayer,
  newBone,
  newLayer,
  removeBone,
  removeKeyAt,
  removeLayer,
  reparentBone,
  setAnimSettings,
  setBoneRestOrigin,
  setBoneRestTip,
  setLayerPivot,
  uniqueLayerName,
  upsertKey,
} from "./document";
import { normalizeDoc, serializeDoc } from "./serialize";
import { buildRenderPlan, buildLayerMatrices } from "./renderPlan";
import { autoColumns, buildZip, computeSheetLayout, crc32, frameFileName, sanitizeBaseName } from "./exportPlan";
import { getFlowStatus, getHint, jointForPartName } from "./flow";
import { DEMO, DEMO_RASTER, FIGHT_CLIPS, FIGHT_DURATION, buildDemoDoc } from "./demo";

const approx = (v: number, expected: number, eps = 1e-9) => expect(Math.abs(v - expected)).toBeLessThan(eps);
const approxPoint = (p: { x: number; y: number }, x: number, y: number, eps = 1e-9) => {
  approx(p.x, x, eps);
  approx(p.y, y, eps);
};

function twoBoneDoc(): { doc: Doc; root: Bone; child: Bone } {
  const doc = createDoc({ name: "t", width: 200, height: 200, fps: 10, duration: 10 });
  const root = newBone("Root", { id: "root", x: 100, y: 100, rotation: 0, length: 50 });
  const child = newBone("Child", { id: "child", parentId: "root", x: 50, y: 0, rotation: 0, length: 40 });
  doc.bones.push(root, child);
  return { doc, root, child };
}

describe("affine math", () => {
  it("composes, applies and inverts matrices", () => {
    const m = mul(rotateMat(Math.PI / 2), mul(scaleMat(2, 3), [1, 0, 0, 1, 0, 0]));
    approxPoint(apply(m, { x: 1, y: 1 }), -3, 2);
    const inv = invert(m)!;
    expect(inv).not.toBeNull();
    const p = apply(inv, apply(m, { x: 4, y: -7 }));
    approxPoint(p, 4, -7);
    expect(invert([0, 0, 0, 0, 5, 5])).toBeNull();
  });

  it("computes matrix direction and identity detection", () => {
    approx(angleOf(rotateMat(Math.PI / 3)), Math.PI / 3);
    expect(isIdentity(IDENTITY)).toBe(true);
    expect(isIdentity(rotateMat(0.2))).toBe(false);
    expect(decompose(mul(rotateMat(1), [1, 0, 0, 1, 7, 9])).rotation).toBeCloseTo(1, 10);
    expect(mul(IDENTITY, IDENTITY)).toEqual([1, 0, 0, 1, 0, 0]);
  });
});

describe("bone transforms", () => {
  it("builds rest world matrices through the hierarchy", () => {
    const { doc } = twoBoneDoc();
    const worlds = worldMatrices(doc.bones);
    approxPoint(apply(worlds.get("root")!, { x: 0, y: 0 }), 100, 100);
    approxPoint(apply(worlds.get("child")!, { x: 0, y: 0 }), 150, 100);
    approx(angleOf(worlds.get("child")!), 0);
  });

  it("applies pose offsets around the bone origin and propagates to children", () => {
    const { doc } = twoBoneDoc();
    const poses = new Map<string, Pose>([["root", { dx: 0, dy: 0, rotation: Math.PI / 2, scaleX: 1, scaleY: 1 }]]);
    const worlds = worldMatrices(doc.bones, (id) => poses.get(id));
    // Root rotates 90° about (100,100); child origin (50,0) goes to (100,150).
    approxPoint(apply(worlds.get("child")!, { x: 0, y: 0 }), 100, 150);
    approx(angleOf(worlds.get("child")!), Math.PI / 2);
    // Child inherits the parent's rotation and points along +Y.
    approxPoint(apply(worlds.get("child")!, { x: 40, y: 0 }), 100, 190);
  });

  it("transforms child translations with the parent, not the child's own rotation", () => {
    const doc = createDoc({ name: "t", width: 100, height: 100 });
    doc.bones.push(
      newBone("A", { id: "a", x: 0, y: 0, rotation: 0, length: 10 }),
      newBone("B", { id: "b", parentId: "a", x: 30, y: 0, rotation: Math.PI / 2, length: 10 }),
    );
    const poses = new Map<string, Pose>([["b", { dx: 0, dy: 0, rotation: 0, scaleX: 1, scaleY: 1 }]]);
    const worlds = worldMatrices(doc.bones, (id) => poses.get(id));
    approxPoint(apply(worlds.get("b")!, { x: 0, y: 0 }), 30, 0);
    approxPoint(apply(worlds.get("b")!, { x: 10, y: 0 }), 30, 10);
  });

  it("scales a bone along its own axis", () => {
    const doc = createDoc({ name: "t", width: 100, height: 100 });
    doc.bones.push(newBone("A", { id: "a", x: 0, y: 0, rotation: 0, length: 10 }));
    const worlds = worldMatrices(doc.bones, () => ({ dx: 0, dy: 0, rotation: 0, scaleX: 2, scaleY: 1 }));
    approxPoint(apply(worlds.get("a")!, { x: 10, y: 0 }), 20, 0);
  });

  it("gives identity follower deltas at rest and rotates bound layers with the bone origin", () => {
    const { doc } = twoBoneDoc();
    const rest = followerDeltas(doc.bones, () => undefined);
    expect(isIdentity(rest.get("root")!)).toBe(true);
    expect(isIdentity(rest.get("child")!)).toBe(true);

    const poses = new Map<string, Pose>([["root", { dx: 10, dy: 0, rotation: Math.PI / 2, scaleX: 1, scaleY: 1 }]]);
    const deltas = followerDeltas(doc.bones, (id) => poses.get(id));
    const d = deltas.get("root")!;
    // Root: +90° about (100,100) then dx=10. (110,50) → (-50,10)+(110,100) = (160,110).
    approxPoint(apply(d, { x: 110, y: 50 }), 160, 110);
    // The child's rest origin (150,100) follows its parent to (110,150).
    const childD = deltas.get("child")!;
    approxPoint(apply(childD, { x: 150, y: 100 }), 110, 150);
    // Child art 40 px along its axis lands at (110,190).
    approxPoint(apply(childD, { x: 190, y: 100 }), 110, 190);
  });

  it("handles cycles and dangling parents without crashing", () => {
    const doc = createDoc({ name: "t", width: 100, height: 100 });
    doc.bones.push(
      newBone("A", { id: "a", parentId: "b", x: 10, y: 0 }),
      newBone("B", { id: "b", parentId: "a", x: 20, y: 0 }),
      newBone("C", { id: "c", parentId: "missing", x: 5, y: 5 }),
    );
    const worlds = worldMatrices(doc.bones);
    expect(worlds.size).toBe(3);
    expect(Number.isFinite(apply(worlds.get("a")!, { x: 0, y: 0 }).x)).toBe(true);
    approxPoint(apply(worlds.get("c")!, { x: 0, y: 0 }), 5, 5);
  });

  it("converts document points/angles into parent-local space", () => {
    const parent: Mat = mul([1, 0, 0, 1, 10, 20], rotateMat(Math.PI / 2));
    approxPoint(docToLocal(parent, { x: 10, y: 120 }), 100, 0);
    approx(localAngle(parent, 0), -Math.PI / 2);
    expect(docToLocal(null, { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
    approx(localAngle(null, 0.5), 0.5);
  });
});

describe("keyframe interpolation", () => {
  const keys: Key[] = [
    { frame: 10, dx: 10, dy: 0, rotation: 1, scaleX: 2, scaleY: 1 },
    { frame: 0, dx: 0, dy: 0, rotation: 0, scaleX: 1, scaleY: 1 },
  ];

  it("returns the default pose with no keys", () => {
    expect(sampleTrack([], 5)).toEqual(ZERO_POSE);
  });

  it("holds before the first and after the last key", () => {
    expect(sampleTrack(keys, -5)).toEqual(ZERO_POSE);
    approx(sampleTrack(keys, 99).rotation, 1);
    approx(sampleTrack(keys, 99).scaleX, 2);
  });

  it("interpolates linearly between surrounding keys (even when unsorted)", () => {
    const mid = sampleTrack(keys, 5);
    approx(mid.dx, 5);
    approx(mid.rotation, 0.5);
    approx(mid.scaleX, 1.5);
    approx(mid.scaleY, 1);
    const quarter = sampleTrack(keys, 2.5);
    approx(quarter.dx, 2.5);
    approx(quarter.rotation, 0.25);
  });

  it("samples a document pose per bone", () => {
    const { doc } = twoBoneDoc();
    upsertKey(doc, "root", 0, { ...ZERO_POSE });
    upsertKey(doc, "root", 4, { dx: 8, dy: 0, rotation: 0, scaleX: 1, scaleY: 1 });
    approx(poseAtFrame(doc, "root", 2).dx, 4);
    approx(poseAtFrame(doc, "child", 2).dx, 0);
  });
});

describe("layers", () => {
  it("creates, reorders and removes layers", () => {
    const doc = createDoc({ name: "t", width: 64, height: 64 });
    const a = insertLayer(doc, newLayer("A"));
    const b = insertLayer(doc, newLayer("B"));
    const c = insertLayer(doc, newLayer("C"), 1);
    expect(doc.layers.map((l) => l.name)).toEqual(["A", "C", "B"]);
    expect(moveLayer(doc, b.id, 1)).toBe(false); // already at the top
    expect(moveLayer(doc, b.id, -1)).toBe(true); // B moves behind C
    expect(doc.layers.map((l) => l.name)).toEqual(["A", "B", "C"]);
    expect(moveLayer(doc, a.id, -1)).toBe(false); // already at the bottom
    expect(moveLayer(doc, c.id, 1)).toBe(false);
    expect(moveLayer(doc, "nope", 1)).toBe(false);
    expect(layerIndex(doc, c.id)).toBe(2);
    expect(removeLayer(doc, b.id)?.name).toBe("B");
    expect(doc.layers.map((l) => l.name)).toEqual(["A", "C"]);
    expect(uniqueLayerName(doc, "A")).toBe("A 2");
    expect(uniqueLayerName(doc, "Z")).toBe("Z");
  });

  it("marks parts, stores pivots and binds bones", () => {
    const { doc } = twoBoneDoc();
    const layer = insertLayer(doc, newLayer("Braço"));
    markPart(doc, layer.id, true);
    setLayerPivot(doc, layer.id, { x: 10.12345, y: 20.98765 });
    expect(layer.isPart).toBe(true);
    expect(layer.pivot).toEqual({ x: 10.12, y: 20.99 });
    expect(bindLayer(doc, layer.id, "root")?.boneId).toBe("root");
    expect(bindLayer(doc, layer.id, "nope")).toBeNull();
    expect(layer.boneId).toBe("root");
    bindLayer(doc, layer.id, null);
    expect(layer.boneId).toBeNull();
  });

  it("setting a pivot marks the layer as a part", () => {
    const doc = createDoc({ name: "t", width: 10, height: 10 });
    const layer = insertLayer(doc, newLayer("x"));
    setLayerPivot(doc, layer.id, { x: 1, y: 2 });
    expect(layer.isPart).toBe(true);
    setLayerPivot(doc, layer.id, null);
    expect(layer.pivot).toBeNull();
  });

  it("selects cel rasters with hold semantics", () => {
    const layer = newLayer("Cels");
    layer.image = "base";
    layer.cels = { "0": "c0", "3": "c3" };
    expect(celModeOf(layer)).toBe(true);
    expect(celFrameList(layer)).toEqual([0, 3]);
    expect(activeRasterOf(layer, 0)).toEqual({ rasterId: "c0", cel: true });
    expect(activeRasterOf(layer, 2)).toEqual({ rasterId: "c0", cel: true });
    expect(activeRasterOf(layer, 3)).toEqual({ rasterId: "c3", cel: true });
    expect(activeRasterOf(layer, 50)).toEqual({ rasterId: "c3", cel: true });

    const noCels = newLayer("Base");
    noCels.image = "base";
    expect(activeRasterOf(noCels, 7)).toEqual({ rasterId: "base", cel: false });

    const late = newLayer("Late");
    late.image = "base";
    late.cels = { "2": "c2" };
    expect(activeRasterOf(late, 0).rasterId).toBeNull();
    expect(activeRasterOf(late, 1).rasterId).toBeNull();
  });

  it("collects every raster id referenced by the document", () => {
    const doc = createDoc({ name: "t", width: 10, height: 10 });
    const l = insertLayer(doc, newLayer("a", { image: "base", cels: { "0": "c0", "4": "c4" } }));
    insertLayer(doc, newLayer("b"));
    expect([...collectRasterIds(doc)].sort()).toEqual(["base", "c0", "c4"]);
    expect(l.image).toBe("base");
  });
});

describe("bones in the document", () => {
  it("removes a bone keeping grandchildren in place and detaching layers", () => {
    const doc = createDoc({ name: "t", width: 400, height: 400 });
    const a = newBone("A", { id: "a", x: 100, y: 100, rotation: 0, length: 10 });
    const b = newBone("B", { id: "b", parentId: "a", x: 50, y: 0, rotation: Math.PI / 2, length: 10 });
    const c = newBone("C", { id: "c", parentId: "b", x: 30, y: 0, rotation: 0, length: 10 });
    doc.bones.push(a, b, c);
    const layer = insertLayer(doc, newLayer("L", { boneId: "b" }));
    upsertKey(doc, "b", 0, { ...ZERO_POSE });
    upsertKey(doc, "c", 0, { ...ZERO_POSE, dx: 5 });

    const before = apply(worldMatrices(doc.bones).get("c")!, { x: 0, y: 0 });
    approxPoint(before, 150, 130);
    expect(removeBone(doc, "b")).toBe(true);
    expect(findBone(doc, "b")).toBeUndefined();
    expect(findBone(doc, "c")?.parentId).toBe("a");
    const after = apply(worldMatrices(doc.bones).get("c")!, { x: 0, y: 0 });
    approxPoint(after, before.x, before.y, 1e-9);
    approx(angleOf(worldMatrices(doc.bones).get("c")!), Math.PI / 2);
    expect(layer.boneId).toBeNull();
    expect(doc.anim.tracks.some((t) => t.boneId === "b")).toBe(false);
    expect(doc.anim.tracks.some((t) => t.boneId === "c")).toBe(true);
    expect(removeBone(doc, "zzz")).toBe(false);
  });

  it("reparents without moving the bone in the rest pose", () => {
    const doc = createDoc({ name: "t", width: 400, height: 400 });
    const a = newBone("A", { id: "a", x: 100, y: 100, rotation: 0.4 });
    const b = newBone("B", { id: "b", parentId: "a", x: 60, y: 10, rotation: -0.3 });
    const c = newBone("C", { id: "c", parentId: "b", x: 25, y: -5, rotation: 0.8 });
    doc.bones.push(a, b, c);
    const worldC = apply(worldMatrices(doc.bones).get("c")!, { x: 0, y: 0 });
    const angleC = angleOf(worldMatrices(doc.bones).get("c")!);

    expect(reparentBone(doc, "c", "a")).toBe(true);
    const afterWorld = apply(worldMatrices(doc.bones).get("c")!, { x: 0, y: 0 });
    approxPoint(afterWorld, worldC.x, worldC.y);
    approx(angleOf(worldMatrices(doc.bones).get("c")!), angleC);

    expect(reparentBone(doc, "a", "c")).toBe(false); // would create a cycle
    expect(reparentBone(doc, "a", "a")).toBe(false);
    expect(reparentBone(doc, "c", null)).toBe(true);
    expect(findBone(doc, "c")?.parentId).toBeNull();
    approxPoint(apply(worldMatrices(doc.bones).get("c")!, { x: 0, y: 0 }), worldC.x, worldC.y);
    expect(reparentBone(doc, "nope", "a")).toBe(false);
  });

  it("sets rest origin and tip in document coordinates", () => {
    const doc = createDoc({ name: "t", width: 400, height: 400 });
    const parent = newBone("P", { id: "p", x: 100, y: 100, rotation: Math.PI / 2 });
    parent.rotation = Math.PI / 2;
    parent.length = 100;
    const child = newBone("C", { id: "c", parentId: "p", x: 0, y: 0, rotation: 0, length: 10 });
    doc.bones.push(parent, child);
    expect(setBoneRestOrigin(doc, "c", { x: 100, y: 180 })).toBe(true);
    approx(child.x, 80);
    approx(child.y, 0);
    approxPoint(apply(worldMatrices(doc.bones).get("c")!, { x: 0, y: 0 }), 100, 180);

    expect(setBoneRestTip(doc, "c", { x: 100, y: 120 })).toBe(true);
    approx(child.length, 60);
    approx(angleOf(worldMatrices(doc.bones).get("c")!), -Math.PI / 2);
    approxPoint(apply(worldMatrices(doc.bones).get("c")!, { x: child.length, y: 0 }), 100, 120);
  });
});

describe("keyframes in the document", () => {
  it("upserts, clamps and removes keys and empty tracks", () => {
    const { doc } = twoBoneDoc();
    const k = upsertKey(doc, "root", 3, { dx: 1.23456, dy: 0, rotation: 0.123456, scaleX: 1, scaleY: 1 })!;
    expect(k.frame).toBe(3);
    expect(k.dx).toBe(1.23);
    expect(k.rotation).toBe(0.1235);
    upsertKey(doc, "root", 3, { ...ZERO_POSE, dy: 4 });
    const track = getTrack(doc, "root")!;
    expect(track.keys).toHaveLength(1);
    expect(getKeyAt(track, 3)!.dy).toBe(4);
    expect(track.keys[0].dx).toBe(0);

    upsertKey(doc, "root", 99, { ...ZERO_POSE });
    expect(getKeyAt(track, 9)).toBeDefined();
    expect(upsertKey(doc, "missing", 0, { ...ZERO_POSE })).toBeNull();

    expect(removeKeyAt(doc, "root", 3)).toBe(true);
    expect(removeKeyAt(doc, "root", 3)).toBe(false);
    expect(getTrack(doc, "root", false)).toBeDefined(); // still has the clamped key at 9
    expect(removeKeyAt(doc, "root", 9)).toBe(true);
    expect(doc.anim.tracks.find((t) => t.boneId === "root")).toBeUndefined();
  });

  it("prunes keys when the duration shrinks and clamps fps", () => {
    const { doc } = twoBoneDoc();
    upsertKey(doc, "root", 0, { ...ZERO_POSE });
    upsertKey(doc, "root", 8, { ...ZERO_POSE, dx: 3 });
    upsertKey(doc, "child", 8, { ...ZERO_POSE });
    setAnimSettings(doc, { fps: 500, duration: 5 });
    expect(doc.anim.fps).toBe(60);
    expect(doc.anim.duration).toBe(5);
    expect(animatedFrames(doc)).toEqual([0]);
    expect(doc.anim.tracks.map((t) => t.boneId)).toEqual(["root"]);
    setAnimSettings(doc, { fps: 0, duration: 1000, loop: false });
    expect(doc.anim.fps).toBe(1);
    expect(doc.anim.duration).toBe(240);
    expect(doc.anim.loop).toBe(false);
  });

  it("copies and pastes whole poses between frames", () => {
    const { doc } = twoBoneDoc();
    upsertKey(doc, "root", 0, { ...ZERO_POSE });
    upsertKey(doc, "child", 0, { ...ZERO_POSE, rotation: 0.5 });
    upsertKey(doc, "root", 6, { ...ZERO_POSE, dx: 20, rotation: 1 });
    upsertKey(doc, "child", 6, { ...ZERO_POSE, rotation: 2 });

    const pose = capturePose(doc, 6);
    expect(Object.keys(pose).sort()).toEqual(["child", "root"]);
    applyPose(doc, 3, pose);
    approx(poseAtFrame(doc, "root", 3).dx, 20);
    approx(poseAtFrame(doc, "child", 3).rotation, 2);
    approx(poseAtFrame(doc, "root", 9).dx, 20); // holds after the last key
    expect(animatedFrames(doc)).toEqual([0, 3, 6]);
  });
});

describe("serialisation", () => {
  it("round-trips a full document", () => {
    const doc = buildDemoDoc("rigged");
    const parsed = normalizeDoc(JSON.parse(serializeDoc(doc)));
    expect(parsed).toEqual(doc);
  });

  it("rejects malformed documents", () => {
    expect(normalizeDoc(null)).toBeNull();
    expect(normalizeDoc("nope")).toBeNull();
    expect(normalizeDoc({ width: "a", height: 10 })).toBeNull();
    expect(normalizeDoc({ width: -5, height: 10 })).toBeNull();
  });

  it("repairs dangling references, cycles, duplicates and out-of-range keys", () => {
    const raw = {
      name: "x",
      width: 10.4,
      height: 99999,
      layers: [
        { id: "dup", name: "A", image: "r1", boneId: "missing-bone", cels: { "1": "c1", bad: "x" } },
        { id: "dup", name: "B", boneId: "b1" },
        { nope: true },
      ],
      bones: [
        { id: "b1", name: "B1", parentId: "b1", x: 1, y: 2, rotation: 0, length: 999999 },
        { id: "b2", name: "B2", parentId: "b1" },
        { id: "b3", name: "B3", parentId: "b2" },
      ],
      anim: {
        fps: 0,
        duration: 10,
        tracks: [
          { boneId: "b1", keys: [{ frame: 0, dx: 1 }, { frame: 50, dx: 2 }, { frame: 0.4, dx: 9 }] },
          { boneId: "ghost", keys: [{ frame: 0 }] },
        ],
      },
    };
    const doc = normalizeDoc(raw)!;
    expect(doc.width).toBe(16);
    expect(doc.height).toBe(2048);
    expect(doc.layers).toHaveLength(2);
    expect(doc.layers[0].id).not.toBe(doc.layers[1].id);
    expect(doc.layers[0].boneId).toBeNull();
    expect(doc.layers[0].cels).toEqual({ "1": "c1" });
    expect(doc.layers[1].boneId).toBe("b1");
    expect(doc.bones).toHaveLength(3);
    expect(doc.bones[0].parentId).toBeNull();
    expect(doc.bones[2].parentId).toBe("b2");
    expect(doc.bones[0].length).toBe(2048);
    expect(doc.anim.fps).toBe(1);
    expect(doc.anim.tracks).toHaveLength(1);
    expect(doc.anim.tracks[0].keys.map((k) => k.frame)).toEqual([0]);
    expect(doc.anim.tracks[0].keys[0].scaleX).toBe(1);
  });

  it("breaks parent cycles on load", () => {
    const raw = {
      width: 64,
      height: 64,
      layers: [],
      bones: [
        { id: "a", parentId: "b", name: "A" },
        { id: "b", parentId: "a", name: "B" },
      ],
      anim: { fps: 12, duration: 24, tracks: [] },
    };
    const doc = normalizeDoc(raw)!;
    expect(doc.bones.some((b) => b.parentId === null)).toBe(true);
    expect(() => worldMatrices(doc.bones)).not.toThrow();
  });
});

describe("render plan", () => {
  function sceneDoc(): Doc {
    const { doc, root, child } = twoBoneDoc();
    insertLayer(doc, newLayer("Fundo", { id: "l_bg", image: "r_bg" }));
    insertLayer(doc, newLayer("Braço", { id: "l_arm", image: "r_arm", isPart: true, boneId: "child", pivot: { x: 150, y: 100 } }));
    insertLayer(doc, newLayer("Oculto", { id: "l_hidden", image: "r_hidden", visible: false }));
    insertLayer(doc, newLayer("Cels", { id: "l_cels", cels: { "0": "r_c0", "3": "r_c3" } }));
    upsertKey(doc, root.id, 0, { ...ZERO_POSE, rotation: Math.PI / 2 });
    upsertKey(doc, child.id, 0, { ...ZERO_POSE });
    expect(child.parentId).toBe(root.id);
    return doc;
  }

  it("emits visible ops in paint order with identity matrices in rest mode", () => {
    const doc = sceneDoc();
    const plan = buildRenderPlan(doc, 0, { mode: "rest" });
    expect(plan.ops.map((o) => o.layerId)).toEqual(["l_bg", "l_arm", "l_cels"]);
    expect(plan.ops.every((op) => isIdentity(op.matrix))).toBe(true);
    expect(plan.ops.map((o) => o.rasterId)).toEqual(["r_bg", "r_arm", "r_c0"]);
    expect(plan.ops.map((o) => o.cel)).toEqual([false, false, true]);
    expect(plan.ghosts).toEqual([]);
  });

  it("moves bound layers in anim mode and keeps unbound layers still", () => {
    const doc = sceneDoc();
    const plan = buildRenderPlan(doc, 0, { mode: "anim" });
    const arm = plan.ops.find((o) => o.layerId === "l_arm")!;
    const bg = plan.ops.find((o) => o.layerId === "l_bg")!;
    expect(isIdentity(bg.matrix)).toBe(true);
    expect(isIdentity(arm.matrix)).toBe(false);
    // Root rotated 90° about (100,100); child rest origin (150,100) → (100,150).
    // Layer art point (110,90) is (-40,-10) from the rest origin → (110,110).
    // (Key rotations are stored rounded to 4 decimals, hence the tolerance.)
    const p = apply(arm.matrix, { x: 110, y: 90 });
    approxPoint(p, 110, 110, 1e-2);
    // Matrices map every layer, even hidden ones.
    const matrices = buildLayerMatrices(doc, 0, "anim");
    expect(isIdentity(matrices.get("l_hidden")!)).toBe(true);
    expect(isIdentity(matrices.get("l_arm")!)).toBe(false);
  });

  it("holds cels until the next drawing", () => {
    const doc = sceneDoc();
    const rasterAt = (f: number) => buildRenderPlan(doc, f, { mode: "rest" }).ops.find((o) => o.layerId === "l_cels")?.rasterId;
    expect(rasterAt(0)).toBe("r_c0");
    expect(rasterAt(2)).toBe("r_c0");
    expect(rasterAt(3)).toBe("r_c3");
    expect(rasterAt(9)).toBe("r_c3");
  });

  it("creates onion-skin ghosts from the previous frame's cel layers only", () => {
    const doc = sceneDoc();
    const plan = buildRenderPlan(doc, 4, { mode: "rest", onion: true });
    expect(plan.ghosts).toHaveLength(1);
    expect(plan.ghosts[0].layerId).toBe("l_cels");
    expect(plan.ghosts[0].rasterId).toBe("r_c3");
    expect(buildRenderPlan(doc, 4, { mode: "rest", onion: false }).ghosts).toEqual([]);
    expect(buildRenderPlan(doc, 0, { mode: "rest", onion: true }).ghosts).toEqual([]);
    const ghostAtOne = buildRenderPlan(doc, 1, { mode: "rest", onion: true });
    expect(ghostAtOne.ghosts[0].rasterId).toBe("r_c0");
  });

  it("defaults to anim mode when no options are given", () => {
    const doc = sceneDoc();
    const plan = buildRenderPlan(doc, 0);
    const arm = plan.ops.find((o) => o.layerId === "l_arm")!;
    expect(isIdentity(arm.matrix)).toBe(false);
  });
});

describe("export layout", () => {
  it("computes a sheet layout with spacing between sprites", () => {
    const layout = computeSheetLayout({ frameCount: 24, frameW: 640, frameH: 640, columns: 6, padding: 8 });
    expect(layout.cols).toBe(6);
    expect(layout.rows).toBe(4);
    expect(layout.sheetW).toBe(6 * 640 + 5 * 8);
    expect(layout.sheetH).toBe(4 * 640 + 3 * 8);
    expect(layout.placements).toHaveLength(24);
    expect(layout.placements[7]).toMatchObject({ frame: 7, col: 1, row: 1, x: 648, y: 648, w: 640, h: 640 });
    expect(layout.placements[23]).toMatchObject({ col: 5, row: 3, x: 5 * 648, y: 3 * 648 });
  });

  it("clamps columns and padding", () => {
    expect(autoColumns(24)).toBe(5);
    expect(autoColumns(1)).toBe(1);
    const layout = computeSheetLayout({ frameCount: 3, frameW: 10, frameH: 20, columns: 99, padding: -4 });
    expect(layout.cols).toBe(3);
    expect(layout.rows).toBe(1);
    expect(layout.sheetW).toBe(30);
    expect(layout.padding).toBe(0);
    const single = computeSheetLayout({ frameCount: 1, frameW: 10.4, frameH: 5.5, columns: 0, padding: 2 });
    expect(single).toMatchObject({ cols: 1, rows: 1, frameW: 10, frameH: 6, sheetW: 10, sheetH: 6 });
  });

  it("names files safely", () => {
    expect(sanitizeBaseName("Mascote — Exemplo Animado!")).toBe("mascote_exemplo_animado");
    expect(sanitizeBaseName("!!!")).toBe("projeto");
    expect(frameFileName(3, 24)).toBe("frame_0003.png");
    expect(frameFileName(3, 1000)).toBe("frame_0003.png");
  });

  it("computes standard CRC32 values", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });
});

describe("ZIP writer", () => {
  const entries = [
    { name: "frame_0000.png", data: new Uint8Array([137, 80, 78, 71, 1, 2, 3]) },
    { name: "frames/frame_0001.png", data: new Uint8Array(300).fill(42) },
  ];
  const zip = buildZip(entries);

  it("writes local headers, a central directory and an EOCD record", () => {
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(6, true)).toBe(0x0800);
    expect(view.getUint16(8, true)).toBe(0); // stored
    const eocdOffset = zip.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    expect(cdOffset + cdSize).toBe(eocdOffset);
    expect(view.getUint32(cdOffset, true)).toBe(0x02014b50);
    // First local entry payload matches the input bytes.
    const nameLen = view.getUint16(26, true);
    expect(new TextDecoder().decode(zip.subarray(30, 30 + nameLen))).toBe("frame_0000.png");
    expect([...zip.subarray(30 + nameLen, 30 + nameLen + 7)]).toEqual([...entries[0].data]);
  });

  it("produces a ZIP readable by the system unzip tool", async () => {
    const { writeFileSync, mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { execFileSync } = await import("node:child_process");
    const file = join(mkdtempSync(join(tmpdir(), "cflow-")), "test.zip");
    writeFileSync(file, zip);
    const out = execFileSync("unzip", ["-t", file], { encoding: "utf8" });
    expect(out).toContain("No errors detected");
    const listing = execFileSync("unzip", ["-l", file], { encoding: "utf8" });
    expect(listing).toContain("frame_0000.png");
    expect(listing).toContain("frames/frame_0001.png");
  });
});

describe("guided flow", () => {
  it("derives completion status from the document", () => {
    const doc = createDoc({ name: "t", width: 64, height: 64 });
    const empty = getFlowStatus(doc);
    expect(empty).toMatchObject({ art: false, layers: false, parts: false, rig: false, anim: false });

    const arm = insertLayer(doc, newLayer("Braço", { image: "r1" }));
    expect(getFlowStatus(doc).art).toBe(true);
    markPart(doc, arm.id, true);
    expect(getFlowStatus(doc)).toMatchObject({ layers: true, parts: false, rig: false });
    setLayerPivot(doc, arm.id, { x: 1, y: 1 });
    expect(getFlowStatus(doc).parts).toBe(true);
    const bone = newBone("Osso", { id: "b1", x: 0, y: 0, length: 10 });
    doc.bones.push(bone);
    bindLayer(doc, arm.id, bone.id);
    doc.anim.tracks.push({
      boneId: bone.id,
      keys: [0, 5, 9].map((frame) => ({ frame, ...ZERO_POSE })),
    });
    expect(getFlowStatus(doc)).toMatchObject({ rig: true, anim: true });
  });

  it("suggests a joint name from the part name", () => {
    expect(jointForPartName("Braço esquerdo")).toBe("ombro");
    expect(jointForPartName("Antebraço")).toBe("cotovelo");
    expect(jointForPartName("Cabeça")).toBe("pescoço");
    expect(jointForPartName("Perna direita")).toBe("quadril");
    expect(jointForPartName("Tronco")).toBe("quadril");
    expect(jointForPartName("Cauda")).toBe("ponto de articulação");
  });

  it("gives contextual suggestions that follow the document state", () => {
    const doc = createDoc({ name: "t", width: 64, height: 64 });
    const base = { step: "art" as const, mode: "rest" as const, frame: 0, activeLayerId: null, hasSelection: false, onion: false };
    expect(getHint(base, doc)!.key).toBe("art-empty");

    const whole = insertLayer(doc, newLayer("Arte", { image: "r" }));
    expect(getHint(base, doc)!.key).toBe("art-single");
    expect(getHint({ ...base, step: "layers", hasSelection: true }, doc)!.actions[0].kind).toBe("separate");

    markPart(doc, whole.id, true);
    const partsHint = getHint({ ...base, step: "parts" }, doc)!;
    expect(partsHint.text).toContain("pivô");
    expect(partsHint.actions.map((a) => a.kind)).toContain("select-layer");

    setLayerPivot(doc, whole.id, { x: 10, y: 10 });
    expect(getHint({ ...base, step: "parts" }, doc)!.key).toBe("parts-ready");
    expect(getHint({ ...base, step: "rig" }, doc)!.key).toBe("rig-first-bone");

    const bone = newBone("Osso", { id: "b1", x: 0, y: 0, length: 10 });
    doc.bones.push(bone);
    const unbound = getHint({ ...base, step: "rig" }, doc)!;
    expect(unbound.key).toContain("rig-unbound");
    expect(unbound.actions.map((a) => a.kind)).toEqual(["select-layer", "bone-at-pivot"]);
    expect(getHint({ ...base, step: "rig", mode: "anim" }, doc)!.key).toBe("rig-need-rest");

    bindLayer(doc, whole.id, bone.id);
    expect(getHint({ ...base, step: "rig" }, doc)!.key).toBe("rig-ready-for-anim");
    expect(getHint({ ...base, step: "anim", mode: "anim" }, doc)!.key).toBe("anim-poses-0");
    expect(getHint({ ...base, step: "anim", mode: "rest" }, doc)!.key).toBe("anim-need-anim-mode");

    upsertKey(doc, bone.id, 0, ZERO_POSE);
    upsertKey(doc, bone.id, 4, ZERO_POSE);
    expect(getHint({ ...base, step: "anim", mode: "anim" }, doc)!.key).toBe("anim-poses-2");
    upsertKey(doc, bone.id, 8, ZERO_POSE);
    expect(getHint({ ...base, step: "anim", mode: "anim" }, doc)).toBeNull();
    expect(getHint({ ...base, step: "export", mode: "anim" }, doc)).toBeNull();
  });

  it("suggests enabling cel mode hints only when useful", () => {
    const doc = createDoc({ name: "t", width: 64, height: 64 });
    const layer = insertLayer(doc, newLayer("Cels", { image: "r", cels: { "0": "c0" } }));
    const ctx = { step: "anim" as const, mode: "anim" as const, frame: 1, activeLayerId: layer.id, hasSelection: false, onion: false };
    expect(getHint(ctx, doc)!.key).toBe("anim-onion");
    expect(getHint({ ...ctx, onion: true }, doc)).toBeNull();
    expect(getHint({ ...ctx, frame: 0 }, doc)).toBeNull();
  });
});

describe("procedural demo document", () => {
  it("is a fully rigged, animated character", () => {
    const doc = buildDemoDoc("rigged");
    expect(doc.width).toBe(640);
    expect(doc.anim.fps).toBe(12);
    expect(doc.anim.duration).toBe(24);
    const parts = doc.layers.filter((l) => l.isPart);
    expect(parts.map((l) => l.name)).toEqual([
      "Perna esquerda",
      "Perna direita",
      "Tronco",
      "Braço esquerdo",
      "Braço direito",
      "Cabeça",
    ]);
    expect(parts.every((p) => p.pivot !== null && p.boneId !== null)).toBe(true);
    expect(doc.bones).toHaveLength(6);
    for (const p of doc.layers) expect(collectRasterIds(doc).has(p.image!)).toBe(true);
    expect(animatedFrames(doc).length).toBeGreaterThanOrEqual(5);
    expect(getFlowStatus(doc)).toMatchObject({ art: true, layers: true, parts: true, rig: true, anim: true });

    // Rest pose keeps every part exactly where it was drawn.
    const restPlan = buildRenderPlan(doc, 0, { mode: "rest" });
    expect(restPlan.ops.every((op) => isIdentity(op.matrix))).toBe(true);

    // The waving arm actually moves between frames.
    const armBone = doc.bones.find((b) => b.name === "Braço direito")!;
    approx(poseAtFrame(doc, armBone.id, 0).rotation, 0);
    // keyed values are rounded to 4 decimals when stored
    approx(poseAtFrame(doc, armBone.id, 6).rotation, degToRad(-102), 1e-4);
    approx(poseAtFrame(doc, armBone.id, 9).rotation, degToRad(-115), 1e-4);
    const plan0 = buildRenderPlan(doc, 0);
    const plan12 = buildRenderPlan(doc, 12);
    const arm0 = plan0.ops.find((o) => o.rasterId === DEMO_RASTER.armR)!;
    const arm12 = plan12.ops.find((o) => o.rasterId === DEMO_RASTER.armR)!;
    expect(isIdentity(arm0.matrix)).toBe(true);
    expect(isIdentity(arm12.matrix)).toBe(false);
  });

  it("offers an exploded single-layer variant to practise separating parts", () => {
    const doc = buildDemoDoc("parts");
    expect(doc.layers).toHaveLength(1);
    expect(doc.layers[0].name).toBe("Arte");
    expect(doc.layers[0].image).toBe(DEMO_RASTER.sheet);
    expect(doc.bones).toHaveLength(0);
    expect(getFlowStatus(doc)).toMatchObject({ art: true, layers: false, rig: false });
    expect(DEMO_RASTER.armR).toBe("demo_raster_arm_r");
    expect(DEMO.armR.origin.x).toBeGreaterThan(DEMO.armL.origin.x);
  });

  it("builds a rigged, animated fighting-game fighter", () => {
    const doc = buildDemoDoc("fight");
    expect(doc.width).toBe(640);
    expect(doc.anim.fps).toBe(12);
    expect(doc.anim.duration).toBeGreaterThanOrEqual(24);
    expect(doc.anim.loop).toBe(true);
    const parts = doc.layers.filter((l) => l.isPart);
    expect(
      parts.map((l) => l.name),
    ).toEqual(expect.arrayContaining([
      "Cabeça",
      "Tronco",
      "Braço esquerdo",
      "Braço direito",
      "Perna esquerda",
      "Perna direita",
      "Luva esquerda",
      "Luva direita (soco)",
      "Tênis esquerdo",
      "Tênis direito",
    ]));
    expect(parts.every((p) => p.pivot !== null && p.boneId !== null)).toBe(true);
    expect(doc.bones.length).toBeGreaterThanOrEqual(6);
    expect(
      doc.bones.map((b) => b.name),
    ).toEqual(expect.arrayContaining([
      "Pescoço",
      "Ombro esquerdo",
      "Ombro direito",
      "Cotovelo esquerdo",
      "Cotovelo direito",
      "Quadril esquerdo",
      "Quadril direito",
      "Joelho esquerdo",
      "Joelho direito",
    ]));
    for (const p of doc.layers) expect(collectRasterIds(doc).has(p.image!)).toBe(true);
    expect(animatedFrames(doc).length).toBeGreaterThanOrEqual(5);
    expect(getFlowStatus(doc)).toMatchObject({ art: true, layers: true, parts: true, rig: true, anim: true });

    // Rest pose keeps every part exactly where it was drawn.
    const restPlan = buildRenderPlan(doc, 0, { mode: "rest" });
    expect(restPlan.ops.every((op) => isIdentity(op.matrix))).toBe(true);

    // The right elbow bone drives "Soco direita" (frames 24-31).
    const elbow = doc.bones.find((b) => b.name === "Cotovelo direito")!;
    expect(poseAtFrame(doc, elbow.id, 24).rotation).toBe(0);
    expect(poseAtFrame(doc, elbow.id, 29).rotation).not.toBe(0);
    expect(poseAtFrame(doc, elbow.id, 31).rotation).toBe(0);

    // The right knee bone drives "Chute direita" (frames 40-47).
    const knee = doc.bones.find((b) => b.name === "Joelho direito")!;
    expect(poseAtFrame(doc, knee.id, 40).rotation).toBe(0);
    expect(poseAtFrame(doc, knee.id, 44).rotation).not.toBe(0);
    expect(poseAtFrame(doc, knee.id, 47).rotation).toBe(0);

    // The timeline is sliced into 8 action clips covering all 72 frames.
    expect(doc.anim.duration).toBe(FIGHT_DURATION);
    expect(doc.anim.clips).toHaveLength(8);
    expect(doc.anim.clips.map((c) => c.name)).toEqual([
      "Idle",
      "Andar",
      "Soco direita",
      "Soco esquerda",
      "Chute direita",
      "Chute esquerda",
      "Desviar",
      "Golpe corpo a corpo",
    ]);
    expect(doc.anim.clips[0].startFrame).toBe(0);
    expect(doc.anim.clips[doc.anim.clips.length - 1].endFrame).toBe(FIGHT_DURATION - 1);
    for (let i = 1; i < doc.anim.clips.length; i++) {
      expect(doc.anim.clips[i].startFrame).toBe(doc.anim.clips[i - 1].endFrame + 1);
    }
    expect(getClipAtFrame(doc, 0)?.name).toBe("Idle");
    expect(getClipAtFrame(doc, 29)?.name).toBe("Soco direita");
    expect(getClipAtFrame(doc, 68)?.name).toBe("Golpe corpo a corpo");
  });
});

describe("animation clips", () => {
  function clipDoc(): Doc {
    return createDoc({ name: "clipes", width: 200, height: 200, fps: 12, duration: 24 });
  }

  it("normalises raw clips, clamping frames to the duration and sorting", () => {
    const clips = normalizeClips(
      [
        { name: " Depois ", startFrame: 20, endFrame: 200, loop: true },
        { name: "", startFrame: -4, endFrame: 5 },
        { startFrame: "x", endFrame: 3 },
        { name: "Invertido", startFrame: 12, endFrame: 8 },
        null,
      ],
      24,
    );
    expect(clips.map((c) => c.name)).toEqual(["Clipe", "Invertido", "Depois"]);
    expect(clips[0].startFrame).toBe(0);
    expect(clips[1].startFrame).toBe(8);
    expect(clips[1].endFrame).toBe(12);
    // Frames never pass the last frame of a 24-frame document.
    expect(clips[2].endFrame).toBe(23);
    expect(clips[2].loop).toBe(true);
    // Missing/invalid list degrades to an empty clip list.
    expect(normalizeClips(undefined, 24)).toEqual([]);
    expect(normalizeClips("nope", 24)).toEqual([]);
  });

  it("rejects unusable clip payloads", () => {
    expect(normalizeClip(null, 10)).toBeNull();
    expect(normalizeClip([], 10)).toBeNull();
    expect(normalizeClip({ name: "sem quadros" }, 10)).toBeNull();
    expect(normalizeClip({ startFrame: NaN, endFrame: 2 }, 10)).toBeNull();
  });

  it("adds, reads and removes clips in timeline order", () => {
    const doc = clipDoc();
    const walk = addClip(doc, { name: "Andar", startFrame: 12, endFrame: 20, loop: true });
    const idle = addClip(doc, { name: "Idle", startFrame: 0, endFrame: 8, loop: true });
    expect(doc.anim.clips.map((c) => c.name)).toEqual(["Idle", "Andar"]);
    expect(getClip(doc, 1)).toBe(walk);
    expect(getClip(doc, 0)).toBe(idle);
    expect(getClip(doc, 9)).toBeUndefined();
    expect(getClipAtFrame(doc, 5)).toBe(idle);
    expect(getClipAtFrame(doc, 14)).toBe(walk);
    expect(getClipAtFrame(doc, 21)).toBeUndefined();
    expect(removeClip(doc, 0)).toBe(idle);
    expect(removeClip(doc, 5)).toBeNull();
    expect(doc.anim.clips).toEqual([walk]);
  });

  it("keeps clips alive through serialize/load and clamps them when the duration shrinks", () => {
    const doc = clipDoc();
    addClip(doc, { name: "Idle", startFrame: 0, endFrame: 8, loop: true });
    addClip(doc, { name: "Golpe", startFrame: 16, endFrame: 23, loop: false });

    const loaded = normalizeDoc(JSON.parse(serializeDoc(doc)))!;
    expect(loaded.anim.clips).toEqual(doc.anim.clips);

    setAnimSettings(loaded, { duration: 12 });
    expect(loaded.anim.clips.map((c) => [c.startFrame, c.endFrame])).toEqual([
      [0, 8],
      [11, 11],
    ]);
  });

  it("loads files saved before clips existed (defaults to an empty list)", () => {
    const raw = {
      width: 64,
      height: 64,
      layers: [],
      bones: [],
      anim: { fps: 12, duration: 24, tracks: [] },
    };
    const doc = normalizeDoc(raw)!;
    expect(doc.anim.clips).toEqual([]);
    expect(getClipAtFrame(doc, 0)).toBeUndefined();
  });

  it("exposes the fight demo clip table as a contiguous 72-frame timeline", () => {
    expect(FIGHT_DURATION).toBe(72);
    expect(FIGHT_CLIPS).toHaveLength(8);
    expect(FIGHT_CLIPS[0].startFrame).toBe(0);
    expect(FIGHT_CLIPS[FIGHT_CLIPS.length - 1].endFrame).toBe(71);
    expect(FIGHT_CLIPS.reduce((n, c) => n + (c.endFrame - c.startFrame + 1), 0)).toBe(72);
  });
});
