/**
 * Pure render plan: which raster goes where at a given frame.
 * The DOM renderer consumes this plan; tests assert on it directly.
 */
import type { Doc, Layer, RasterId } from "./types";
import { IDENTITY, followerDeltas, poseMapAt, type Mat } from "./transform";
import { activeRasterOf } from "./document";

export type EditMode = "rest" | "anim";

export interface RenderOp {
  layerId: string;
  rasterId: RasterId;
  /** art-space (document px) → document px at this frame */
  matrix: Mat;
  /** true when the layer is animated frame-by-frame */
  cel: boolean;
}

export interface RenderPlan {
  frame: number;
  ops: RenderOp[];
  /** onion-skin drawings of the previous frame (cel layers only) */
  ghosts: RenderOp[];
}

export interface PlanOptions {
  mode?: EditMode;
  onion?: boolean;
}

/** Per-layer art → document matrix for a frame (identity in rest mode). */
export function buildLayerMatrices(doc: Doc, frame: number, mode: EditMode): Map<string, Mat> {
  const out = new Map<string, Mat>();
  for (const layer of doc.layers) out.set(layer.id, IDENTITY);
  if (mode !== "anim") return out;
  const poses = poseMapAt(doc, frame);
  const deltas = followerDeltas(doc.bones, (id) => poses.get(id));
  for (const layer of doc.layers) {
    if (!layer.boneId) continue;
    const d = deltas.get(layer.boneId);
    if (d) out.set(layer.id, d);
  }
  return out;
}

export function layerMatrixFor(
  doc: Doc,
  layer: Layer,
  frame: number,
  mode: EditMode,
): Mat {
  return buildLayerMatrices(doc, frame, mode).get(layer.id) ?? IDENTITY;
}

export function buildRenderPlan(doc: Doc, frame: number, opts: PlanOptions = {}): RenderPlan {
  const mode = opts.mode ?? "anim";
  const matrices = buildLayerMatrices(doc, frame, mode);
  const ops: RenderOp[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const { rasterId, cel } = activeRasterOf(layer, frame);
    if (!rasterId) continue;
    ops.push({
      layerId: layer.id,
      rasterId,
      matrix: matrices.get(layer.id) ?? IDENTITY,
      cel,
    });
  }
  let ghosts: RenderOp[] = [];
  if (opts.onion && frame > 0) {
    const prev = buildRenderPlan(doc, frame - 1, { mode, onion: false });
    ghosts = prev.ops.filter((op) => op.cel);
  }
  return { frame, ops, ghosts };
}
