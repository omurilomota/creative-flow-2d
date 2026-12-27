/**
 * 2D Creative Flow — pure document model.
 * Everything in this file is serialisable plain data (no DOM, no canvas).
 */

export type RasterId = string;

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A layer is a stack entry. It may hold one raster ("base drawing") and/or
 *  manual frame-by-frame cels keyed by frame number. */
export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  /** Marked as an independent character part. */
  isPart: boolean;
  /** Bone this layer follows rigidly (null = not attached). */
  boneId: string | null;
  /** Pivot in the layer's own art space (document coordinates at rest pose). */
  pivot: Vec2 | null;
  /** Base raster: shown when the layer has no cels. */
  image: RasterId | null;
  /** Frame-by-frame cels. Key = frame number (as string for JSON). */
  cels: Record<string, RasterId>;
}

export interface Bone {
  id: string;
  name: string;
  parentId: string | null;
  /** Rest origin, in the parent bone's local space (document space for roots). */
  x: number;
  y: number;
  /** Rest direction, radians, in the parent's local space. */
  rotation: number;
  /** Length in the bone's own local units. */
  length: number;
}

/** Pose offsets relative to the rest pose. */
export interface Pose {
  dx: number;
  dy: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export type Easing = "linear" | "ease-in" | "ease-out" | "ease-in-out" | "step";

export const EASINGS: Easing[] = ["linear", "ease-in", "ease-out", "ease-in-out", "step"];

export function isEasing(v: unknown): v is Easing {
  return typeof v === "string" && EASINGS.includes(v as Easing);
}

export const DEFAULT_EASING: Easing = "linear";

export interface Key extends Pose {
  frame: number;
  /** Curva de interpolação do segmento que sai desta chave (padrão: linear). */
  easing?: Easing;
}

export interface Track {
  boneId: string;
  keys: Key[];
}

/** Named, frame-bounded span of the animation (one action). */
export interface AnimationClip {
  name: string;
  startFrame: number;
  endFrame: number;
  loop: boolean;
}

export interface AnimSettings {
  fps: number;
  duration: number;
  loop: boolean;
  tracks: Track[];
  /** Action clips that slice the timeline into named segments (idle, walk, punch…). */
  clips: AnimationClip[];
}

export interface Doc {
  version: number;
  name: string;
  width: number;
  height: number;
  /** Bottom → top paint order. */
  layers: Layer[];
  bones: Bone[];
  anim: AnimSettings;
}

export const DOC_VERSION = 1;

export const ZERO_POSE: Pose = { dx: 0, dy: 0, rotation: 0, scaleX: 1, scaleY: 1 };

export const LIMITS = {
  minSize: 16,
  maxSize: 2048,
  minFps: 1,
  maxFps: 60,
  minDuration: 1,
  maxDuration: 240,
} as const;
