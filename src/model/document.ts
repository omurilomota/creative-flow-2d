/**
 * Document operations. Pure module: mutates the passed Doc in place and
 * returns the affected records. No DOM, fully unit-testable.
 */
import type { AnimationClip, AnimSettings, Bone, Doc, Easing, Key, Layer, Pose, RasterId, Rect, Track, Vec2 } from "./types";
import { DOC_VERSION, DEFAULT_EASING, LIMITS } from "./types";
import {
  apply,
  decompose,
  docToLocal,
  distance,
  invert,
  localAngle,
  mul,
  restWorldOf,
  sampleTrack,
  worldMatrices,
  type Mat,
} from "./transform";

let uidCounter = 0;
export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter.toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Renomeia o documento (espaços normalizados, no máximo 80 caracteres).
 *  Nomes vazios são ignorados para o projeto nunca ficar sem nome. */
export function renameDoc(doc: Doc, name: string): string {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 80);
  if (clean) doc.name = clean;
  return doc.name;
}

function round(v: number, decimals = 3): number {
  const p = 10 ** decimals;
  return Math.round(v * p) / p;
}

/* ------------------------------------------------------------------ doc */

export function createDoc(opts: {
  name?: string;
  width: number;
  height: number;
  fps?: number;
  duration?: number;
  loop?: boolean;
}): Doc {
  return {
    version: DOC_VERSION,
    name: opts.name ?? "Sem título",
    width: clamp(Math.round(opts.width), LIMITS.minSize, LIMITS.maxSize),
    height: clamp(Math.round(opts.height), LIMITS.minSize, LIMITS.maxSize),
    layers: [],
    bones: [],
    anim: {
      fps: clamp(Math.round(opts.fps ?? 12), LIMITS.minFps, LIMITS.maxFps),
      duration: clamp(Math.round(opts.duration ?? 24), LIMITS.minDuration, LIMITS.maxDuration),
      loop: opts.loop ?? true,
      tracks: [],
      clips: [],
    },
  };
}

/* --------------------------------------------------------------- layers */

export function newLayer(name: string, patch: Partial<Layer> = {}): Layer {
  return {
    id: uid("l"),
    name,
    visible: true,
    locked: false,
    isPart: false,
    boneId: null,
    pivot: null,
    image: null,
    cels: {},
    ...patch,
  };
}

export function findLayer(doc: Doc, id: string | null | undefined): Layer | undefined {
  return id ? doc.layers.find((l) => l.id === id) : undefined;
}

export function layerIndex(doc: Doc, id: string): number {
  return doc.layers.findIndex((l) => l.id === id);
}

export function insertLayer(doc: Doc, layer: Layer, index?: number): Layer {
  const at = index === undefined ? doc.layers.length : clamp(Math.round(index), 0, doc.layers.length);
  doc.layers.splice(at, 0, layer);
  return layer;
}

export function removeLayer(doc: Doc, id: string): Layer | null {
  const i = layerIndex(doc, id);
  if (i < 0) return null;
  return doc.layers.splice(i, 1)[0];
}

/** dir = +1 moves the layer up in the stack (towards the viewer). */
export function moveLayer(doc: Doc, id: string, dir: 1 | -1): boolean {
  const i = layerIndex(doc, id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= doc.layers.length) return false;
  const tmp = doc.layers[i];
  doc.layers[i] = doc.layers[j];
  doc.layers[j] = tmp;
  return true;
}

export function uniqueLayerName(doc: Doc, base: string): string {
  const names = new Set(doc.layers.map((l) => l.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

export function markPart(doc: Doc, layerId: string, isPart: boolean): Layer | null {
  const layer = findLayer(doc, layerId);
  if (!layer) return null;
  layer.isPart = isPart;
  return layer;
}

/** Pivot is stored in the layer's art space. */
export function setLayerPivot(doc: Doc, layerId: string, pivot: Vec2 | null): Layer | null {
  const layer = findLayer(doc, layerId);
  if (!layer) return null;
  layer.pivot = pivot ? { x: round(pivot.x, 2), y: round(pivot.y, 2) } : null;
  if (pivot) layer.isPart = true;
  return layer;
}

export function bindLayer(doc: Doc, layerId: string, boneId: string | null): Layer | null {
  const layer = findLayer(doc, layerId);
  if (!layer) return null;
  if (boneId && !findBone(doc, boneId)) return null;
  layer.boneId = boneId;
  return layer;
}

export function renameLayer(doc: Doc, layerId: string, name: string): Layer | null {
  const layer = findLayer(doc, layerId);
  if (!layer) return null;
  layer.name = name.slice(0, 60) || "Camada";
  return layer;
}

/* ----------------------------------------------------------------- cels */

export function celFrameList(layer: Layer): number[] {
  return Object.keys(layer.cels)
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

export function celModeOf(layer: Layer): boolean {
  return celFrameList(layer).length > 0;
}

/** Raster shown for a layer at a frame (cels hold until the next cel). */
export function activeRasterOf(layer: Layer, frame: number): { rasterId: RasterId | null; cel: boolean } {
  const frames = celFrameList(layer);
  if (frames.length === 0) return { rasterId: layer.image, cel: false };
  let best: number | null = null;
  for (const f of frames) if (f <= frame) best = f;
  if (best === null) return { rasterId: null, cel: true };
  return { rasterId: layer.cels[String(best)] ?? null, cel: true };
}

/* ---------------------------------------------------------------- bones */

export function newBone(name: string, patch: Partial<Bone> = {}): Bone {
  return {
    id: uid("b"),
    name,
    parentId: null,
    x: 0,
    y: 0,
    rotation: 0,
    length: 80,
    ...patch,
  };
}

export function findBone(doc: Doc, id: string | null | undefined): Bone | undefined {
  return id ? doc.bones.find((b) => b.id === id) : undefined;
}

export function nextBoneName(doc: Doc): string {
  const names = new Set(doc.bones.map((b) => b.name));
  let n = doc.bones.length + 1;
  while (names.has(`Osso ${n}`)) n += 1;
  return `Osso ${n}`;
}

export function insertBone(doc: Doc, bone: Bone): Bone {
  doc.bones.push(bone);
  return bone;
}

/** True if `candidate` is `boneId` itself or one of its descendants. */
export function isDescendant(bones: Bone[], candidateId: string, boneId: string): boolean {
  let cur: Bone | undefined = bones.find((b) => b.id === candidateId);
  let guard = 0;
  while (cur && guard < 10_000) {
    if (cur.id === boneId) return true;
    cur = cur.parentId ? bones.find((b) => b.id === cur!.parentId) : undefined;
    guard += 1;
  }
  return false;
}

/**
 * Remove a bone, re-parenting its children so that their rest-pose position
 * in the document is unchanged. Layers bound to it are detached.
 */
export function removeBone(doc: Doc, boneId: string): boolean {
  const idx = doc.bones.findIndex((b) => b.id === boneId);
  if (idx < 0) return false;
  const bone = doc.bones[idx];
  const children = doc.bones.filter((b) => b.parentId === boneId && b.id !== boneId);
  for (const child of children) {
    const merged = mul(restLocalOf(bone), restLocalOf(child));
    const d = decompose(merged);
    child.parentId = bone.parentId;
    child.x = d.x;
    child.y = d.y;
    child.rotation = d.rotation;
  }
  for (const layer of doc.layers) if (layer.boneId === boneId) layer.boneId = null;
  doc.anim.tracks = doc.anim.tracks.filter((t) => t.boneId !== boneId);
  doc.bones.splice(idx, 1);
  return true;
}

function restLocalOf(bone: Bone): Mat {
  const c = Math.cos(bone.rotation);
  const s = Math.sin(bone.rotation);
  return [c, s, -s, c, bone.x, bone.y];
}

/** Change parent while keeping the bone's rest position/rotation in the doc. */
export function reparentBone(doc: Doc, boneId: string, newParentId: string | null): boolean {
  const bone = findBone(doc, boneId);
  if (!bone) return false;
  if (newParentId === bone.parentId) return true;
  if (newParentId) {
    if (!findBone(doc, newParentId)) return false;
    if (isDescendant(doc.bones, newParentId, boneId)) return false;
  }
  const worlds = worldMatrices(doc.bones);
  const target = worlds.get(boneId);
  if (!target) return false;
  const parentWorld = newParentId ? worlds.get(newParentId) ?? null : null;
  const inv = parentWorld ? invert(parentWorld) : null;
  if (parentWorld && !inv) return false;
  const local = inv ? mul(inv, target) : target;
  const d = decompose(local);
  bone.parentId = newParentId;
  // keep full precision: re-parenting must not move the bone at all
  bone.x = d.x;
  bone.y = d.y;
  bone.rotation = d.rotation;
  return true;
}

/** Move the rest origin of a bone to a document-space point. */
export function setBoneRestOrigin(doc: Doc, boneId: string, docPoint: Vec2): boolean {
  const bone = findBone(doc, boneId);
  if (!bone) return false;
  const parentWorld = bone.parentId ? restWorldOf(doc.bones, bone.parentId) : null;
  const local = docToLocal(parentWorld, docPoint);
  bone.x = round(local.x, 3);
  bone.y = round(local.y, 3);
  return true;
}

/** Aim the rest bone at a document point (changes rotation and length). */
export function setBoneRestTip(doc: Doc, boneId: string, docPoint: Vec2): boolean {
  const bone = findBone(doc, boneId);
  if (!bone) return false;
  const world = restWorldOf(doc.bones, boneId);
  const origin = apply(world, { x: 0, y: 0 });
  const parentWorld = bone.parentId ? restWorldOf(doc.bones, bone.parentId) : null;
  const ang = Math.atan2(docPoint.y - origin.y, docPoint.x - origin.x);
  bone.rotation = localAngle(parentWorld, ang);
  bone.length = clamp(distance(origin, docPoint), 4, LIMITS.maxSize);
  return true;
}

export function setBoneRestRotation(doc: Doc, boneId: string, docAngle: number): boolean {
  const bone = findBone(doc, boneId);
  if (!bone) return false;
  const parentWorld = bone.parentId ? restWorldOf(doc.bones, bone.parentId) : null;
  bone.rotation = localAngle(parentWorld, docAngle);
  return true;
}

/* ----------------------------------------------------------------- anim */

export function getTrack(doc: Doc, boneId: string, create = true): Track | null {
  let track = doc.anim.tracks.find((t) => t.boneId === boneId);
  if (!track && create) {
    if (!findBone(doc, boneId)) return null;
    track = { boneId, keys: [] };
    doc.anim.tracks.push(track);
  }
  return track ?? null;
}

export function clampFrame(frame: number, doc: Doc): number {
  return clamp(Math.round(frame), 0, Math.max(0, doc.anim.duration - 1));
}

/** Integer rect clamped to the document, or null when it has no area. */
export function clampRect(rect: Rect, doc: Doc): Rect | null {
  const x0 = Math.round(Math.max(0, Math.min(rect.x, rect.x + rect.w)));
  const y0 = Math.round(Math.max(0, Math.min(rect.y, rect.y + rect.h)));
  const x1 = Math.round(Math.min(doc.width, Math.max(rect.x, rect.x + rect.w)));
  const y1 = Math.round(Math.min(doc.height, Math.max(rect.y, rect.y + rect.h)));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return null;
  return { x: x0, y: y0, w, h };
}

export function getKeyAt(track: Track | null | undefined, frame: number): Key | undefined {
  return track?.keys.find((k) => k.frame === frame);
}

export function upsertKey(doc: Doc, boneId: string, frame: number, pose: Pose, easing: Easing = DEFAULT_EASING): Key | null {
  const track = getTrack(doc, boneId);
  if (!track) return null;
  const f = clampFrame(frame, doc);
  const values = {
    dx: round(pose.dx, 2),
    dy: round(pose.dy, 2),
    rotation: round(pose.rotation, 4),
    scaleX: round(pose.scaleX, 3),
    scaleY: round(pose.scaleY, 3),
    easing,
  };
  const existing = track.keys.find((k) => k.frame === f);
  if (existing) {
    Object.assign(existing, values);
    return existing;
  }
  const key: Key = { frame: f, ...values };
  track.keys.push(key);
  track.keys.sort((a, b) => a.frame - b.frame);
  return key;
}

export function removeKeyAt(doc: Doc, boneId: string, frame: number): boolean {
  const track = doc.anim.tracks.find((t) => t.boneId === boneId);
  if (!track) return false;
  const before = track.keys.length;
  track.keys = track.keys.filter((k) => k.frame !== frame);
  if (track.keys.length === 0) doc.anim.tracks = doc.anim.tracks.filter((t) => t.boneId !== boneId);
  return track.keys.length !== before;
}

/** Distinct frames that hold at least one keyframe. */
export function animatedFrames(doc: Doc): number[] {
  const frames = new Set<number>();
  for (const track of doc.anim.tracks) for (const key of track.keys) frames.add(key.frame);
  return [...frames].sort((a, b) => a - b);
}

export function capturePose(doc: Doc, frame: number): Record<string, Pose> {
  const out: Record<string, Pose> = {};
  for (const track of doc.anim.tracks) {
    if (track.keys.length === 0) continue;
    out[track.boneId] = sampleTrack(track.keys, frame);
  }
  return out;
}

export function applyPose(doc: Doc, frame: number, poses: Record<string, Pose>): number {
  let n = 0;
  for (const [boneId, pose] of Object.entries(poses)) {
    if (upsertKey(doc, boneId, frame, pose)) n += 1;
  }
  return n;
}

export function setAnimSettings(doc: Doc, patch: Partial<Pick<AnimSettings, "fps" | "duration" | "loop">>): void {
  if (patch.fps !== undefined) {
    doc.anim.fps = clamp(Math.round(patch.fps), LIMITS.minFps, LIMITS.maxFps);
  }
  if (patch.loop !== undefined) doc.anim.loop = patch.loop;
  if (patch.duration !== undefined) {
    doc.anim.duration = clamp(Math.round(patch.duration), LIMITS.minDuration, LIMITS.maxDuration);
    const maxFrame = doc.anim.duration - 1;
    for (const track of doc.anim.tracks) track.keys = track.keys.filter((k) => k.frame <= maxFrame);
    doc.anim.tracks = doc.anim.tracks.filter((t) => t.keys.length > 0);
    for (const clip of doc.anim.clips) {
      clip.startFrame = clamp(clip.startFrame, 0, maxFrame);
      clip.endFrame = clamp(clip.endFrame, 0, maxFrame);
    }
    doc.anim.clips = doc.anim.clips.filter((c) => c.startFrame <= c.endFrame);
  }
}

/* ------------------------------------------------------------- clips */

/** Clamps a raw clip to [0, maxFrame] and returns a valid AnimationClip, or null when unusable. */
export function normalizeClip(raw: unknown, maxFrame: number): AnimationClip | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const start = Number(rec.startFrame);
  const end = Number(rec.endFrame);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const hi = Math.max(0, Math.round(maxFrame));
  let s = clamp(Math.round(start), 0, hi);
  let e = clamp(Math.round(end), 0, hi);
  if (s > e) [s, e] = [e, s];
  const rawName = typeof rec.name === "string" ? rec.name.trim() : "";
  return {
    name: rawName ? rawName.slice(0, 60) : "Clipe",
    startFrame: s,
    endFrame: e,
    loop: rec.loop === true,
  };
}

/** Validates, clamps and sorts a raw clip list (frames clamp to the duration). */
export function normalizeClips(raw: unknown, duration: number): AnimationClip[] {
  if (!Array.isArray(raw)) return [];
  const maxFrame = Math.max(0, Math.round(duration) - 1);
  const out: AnimationClip[] = [];
  for (const item of raw) {
    const clip = normalizeClip(item, maxFrame);
    if (clip) out.push(clip);
  }
  out.sort((a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame);
  return out;
}

/** Adds a clip (stored in a normalized, sorted form) and returns it. */
export function addClip(doc: Doc, clip: AnimationClip): AnimationClip {
  const maxFrame = doc.anim.duration - 1;
  const normalized = normalizeClip(clip, maxFrame);
  if (!normalized) throw new Error("addClip: clip inválido");
  doc.anim.clips.push(normalized);
  doc.anim.clips.sort((a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame);
  return normalized;
}

/** Removes the clip at `index` (in the sorted list) and returns it. */
export function removeClip(doc: Doc, index: number): AnimationClip | null {
  const i = Math.round(index);
  if (i < 0 || i >= doc.anim.clips.length) return null;
  return doc.anim.clips.splice(i, 1)[0];
}

/** Returns the clip at `index` (in the sorted list), or undefined. */
export function getClip(doc: Doc, index: number): AnimationClip | undefined {
  const i = Math.round(index);
  return i >= 0 && i < doc.anim.clips.length ? doc.anim.clips[i] : undefined;
}

/** Returns the clip containing `frame` (inclusive), or undefined. */
export function getClipAtFrame(doc: Doc, frame: number): AnimationClip | undefined {
  return doc.anim.clips.find((c) => frame >= c.startFrame && frame <= c.endFrame);
}

/* -------------------------------------------------------------- queries */

export function collectRasterIds(doc: Doc): Set<RasterId> {
  const ids = new Set<RasterId>();
  for (const layer of doc.layers) {
    if (layer.image) ids.add(layer.image);
    for (const id of Object.values(layer.cels)) if (id) ids.add(id);
  }
  return ids;
}

export function layersWithArt(doc: Doc): Layer[] {
  return doc.layers.filter((l) => l.image !== null || celModeOf(l));
}

export function boundLayersOf(doc: Doc, boneId: string): Layer[] {
  return doc.layers.filter((l) => l.boneId === boneId);
}

/** Ensure anim tracks never reference missing bones. */
export function pruneTracks(doc: Doc): void {
  doc.anim.tracks = doc.anim.tracks.filter((t) => findBone(doc, t.boneId));
}
