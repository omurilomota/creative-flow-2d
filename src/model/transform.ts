/**
 * 2D affine math + rig transforms. Pure module (no DOM).
 * Matrices use the [a, b, c, d, e, f] layout:
 *   x' = a*x + c*y + e
 *   y' = b*x + d*y + f
 */
import type { Bone, Doc, Easing, Key, Pose, Vec2 } from "./types";
import { ZERO_POSE, DEFAULT_EASING } from "./types";

export type Mat = [number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

/** Compose: result applies `b` first, then `a`. */
export function mul(a: Mat, b: Mat): Mat {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

export function apply(m: Mat, p: Vec2): Vec2 {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}

export function invert(m: Mat): Mat | null {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const ia = m[3] / det;
  const ib = -m[1] / det;
  const ic = -m[2] / det;
  const id = m[0] / det;
  return [ia, ib, ic, id, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

export function translateMat(x: number, y: number): Mat {
  return [1, 0, 0, 1, x, y];
}

export function rotateMat(rad: number): Mat {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, s, -s, c, 0, 0];
}

export function scaleMat(sx: number, sy: number): Mat {
  return [sx, 0, 0, sy, 0, 0];
}

/** Direction (radians) of the local +X axis after transformation. */
export function angleOf(m: Mat): number {
  return Math.atan2(m[1], m[0]);
}

export function isIdentity(m: Mat, eps = 1e-6): boolean {
  return (
    Math.abs(m[0] - 1) < eps &&
    Math.abs(m[1]) < eps &&
    Math.abs(m[2]) < eps &&
    Math.abs(m[3] - 1) < eps &&
    Math.abs(m[4]) < eps &&
    Math.abs(m[5]) < eps
  );
}

/** Rest-pose local matrix of a bone: translation + rest rotation, no scale. */
export function restLocal(bone: Bone): Mat {
  const c = Math.cos(bone.rotation);
  const s = Math.sin(bone.rotation);
  return [c, s, -s, c, bone.x, bone.y];
}

/** Animated local matrix: pose offsets applied around the bone origin. */
export function poseLocal(bone: Bone, pose: Pose): Mat {
  return mul(
    translateMat(bone.x + pose.dx, bone.y + pose.dy),
    mul(rotateMat(bone.rotation + pose.rotation), scaleMat(pose.scaleX, pose.scaleY)),
  );
}

/**
 * World matrices for all bones. Without `poseOf` this is the rest pose.
 * Cycles / dangling parents are tolerated (treated as roots).
 */
export function worldMatrices(
  bones: Bone[],
  poseOf?: (boneId: string) => Pose | undefined,
): Map<string, Mat> {
  const out = new Map<string, Mat>();
  const byId = new Map(bones.map((b) => [b.id, b] as const));
  const visiting = new Set<string>();

  const rec = (bone: Bone): Mat => {
    const cached = out.get(bone.id);
    if (cached) return cached;
    if (visiting.has(bone.id)) return IDENTITY;
    visiting.add(bone.id);
    const local = poseOf ? poseLocal(bone, poseOf(bone.id) ?? ZERO_POSE) : restLocal(bone);
    const parent = bone.parentId ? byId.get(bone.parentId) : undefined;
    const world = parent ? mul(rec(parent), local) : local;
    visiting.delete(bone.id);
    out.set(bone.id, world);
    return world;
  };

  for (const bone of bones) rec(bone);
  return out;
}

/** Rest world matrix of a single bone. */
export function restWorldOf(bones: Bone[], boneId: string): Mat {
  return worldMatrices(bones).get(boneId) ?? IDENTITY;
}

/**
 * Rigid transform that takes a bound layer from its rest position to its
 * animated position at the sampled pose:  D = W_pose * inverse(W_rest).
 */
export function followerDeltas(
  bones: Bone[],
  poseOf: (boneId: string) => Pose | undefined,
): Map<string, Mat> {
  const rest = worldMatrices(bones);
  const posed = worldMatrices(bones, poseOf);
  const out = new Map<string, Mat>();
  for (const bone of bones) {
    const r = rest.get(bone.id);
    const p = posed.get(bone.id);
    if (!r || !p) continue;
    const inv = invert(r);
    if (!inv) continue;
    out.set(bone.id, mul(p, inv));
  }
  return out;
}

function poseFromKey(k: Key): Pose {
  return { dx: k.dx, dy: k.dy, rotation: k.rotation, scaleX: k.scaleX, scaleY: k.scaleY };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Curva de easing aplicada sobre o `t` normalizado (0 = chave origem, 1 = chave destino). */
export function ease(t: number, easing?: Easing): number {
  const e = easing ?? DEFAULT_EASING;
  switch (e) {
    case "ease-in":
      return t * t;
    case "ease-out":
      return 1 - (1 - t) * (1 - t);
    case "ease-in-out":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "step":
      return 0;
    default:
      return t;
  }
}

/** Interpolação entre chaveframes (mantém fora do intervalo).
 * O easing da chave de origem (`a`) é aplicado ao `t` do segmento. */
export function sampleTrack(keys: Key[], frame: number): Pose {
  if (!keys || keys.length === 0) return { ...ZERO_POSE };
  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return poseFromKey(sorted[0]);
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) return poseFromKey(last);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const span = b.frame - a.frame;
      const tt = span <= 0 ? 1 : (frame - a.frame) / span;
      const t = ease(tt, a.easing);
      return {
        dx: lerp(a.dx, b.dx, t),
        dy: lerp(a.dy, b.dy, t),
        rotation: lerp(a.rotation, b.rotation, t),
        scaleX: lerp(a.scaleX, b.scaleX, t),
        scaleY: lerp(a.scaleY, b.scaleY, t),
      };
    }
  }
  return poseFromKey(last);
}

export function poseAtFrame(doc: Doc, boneId: string, frame: number): Pose {
  const track = doc.anim.tracks.find((t) => t.boneId === boneId);
  return sampleTrack(track ? track.keys : [], frame);
}

/** Sampled poses of every animated bone at a frame. */
export function poseMapAt(doc: Doc, frame: number): Map<string, Pose> {
  const map = new Map<string, Pose>();
  for (const track of doc.anim.tracks) map.set(track.boneId, sampleTrack(track.keys, frame));
  return map;
}

/** Convert a rest-pose document point into a parent bone's local space. */
export function docToLocal(parentRestWorld: Mat | null, p: Vec2): Vec2 {
  if (!parentRestWorld) return { x: p.x, y: p.y };
  const inv = invert(parentRestWorld);
  return inv ? apply(inv, p) : { x: p.x, y: p.y };
}

/** Convert a rest-pose document angle into a parent bone's local angle. */
export function localAngle(parentRestWorld: Mat | null, docAngle: number): number {
  if (!parentRestWorld) return docAngle;
  return docAngle - angleOf(parentRestWorld);
}

/** Exact decomposition for rest matrices (translation + rotation, no scale). */
export function decompose(m: Mat): { x: number; y: number; rotation: number } {
  return { x: m[4], y: m[5], rotation: Math.atan2(m[1], m[0]) };
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
