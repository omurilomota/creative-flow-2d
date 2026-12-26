/**
 * Procedural demo character ("original assets"): geometry + rig, pure data.
 * The raster painting lives in src/render/demoPaint.ts (DOM).
 */
import type { Bone, Doc, Layer, Pose, Vec2 } from "./types";
import {
  bindLayer,
  createDoc,
  insertLayer,
  markPart,
  newBone,
  newLayer,
  setLayerPivot,
  upsertKey,
} from "./document";
import { degToRad, distance, docToLocal, localAngle, restLocal } from "./transform";

export type DemoVariant = "rigged" | "parts";

/** Document-space rest geometry of the mascot. */
export const DEMO = {
  head: { cx: 320, cy: 124, rx: 46, ry: 44, neck: { x: 320, y: 178 } as Vec2 },
  torso: {
    x: 276,
    y: 180,
    w: 88,
    h: 152,
    neck: { x: 320, y: 178 } as Vec2,
    pelvis: { x: 320, y: 332 } as Vec2,
    shoulderL: { x: 276, y: 198 } as Vec2,
    shoulderR: { x: 364, y: 198 } as Vec2,
    hipL: { x: 300, y: 330 } as Vec2,
    hipR: { x: 340, y: 330 } as Vec2,
  },
  armL: { origin: { x: 276, y: 198 } as Vec2, end: { x: 256, y: 296 } as Vec2, width: 26 },
  armR: { origin: { x: 364, y: 198 } as Vec2, end: { x: 384, y: 296 } as Vec2, width: 26 },
  legL: { origin: { x: 300, y: 330 } as Vec2, end: { x: 296, y: 424 } as Vec2, width: 30 },
  legR: { origin: { x: 340, y: 330 } as Vec2, end: { x: 344, y: 424 } as Vec2, width: 30 },
} as const;

/** Raster ids referenced by the demo document. */
export const DEMO_RASTER = {
  head: "demo_raster_head",
  torso: "demo_raster_torso",
  armL: "demo_raster_arm_l",
  armR: "demo_raster_arm_r",
  legL: "demo_raster_leg_l",
  legR: "demo_raster_leg_r",
  sheet: "demo_raster_sheet",
} as const;

/** Offsets used only for the "partes para montar" exploded layout. */
export const DEMO_SHEET_OFFSET: Record<string, Vec2> = {
  head: { x: -222, y: -40 },
  torso: { x: -6, y: -142 },
  armL: { x: 209, y: -149 },
  armR: { x: 189, y: -149 },
  legL: { x: -219, y: -45 },
  legR: { x: -157, y: -45 },
};

function boneBetween(
  name: string,
  parentId: string | null,
  parentRestLocal: ReturnType<typeof restLocal> | null,
  originDoc: Vec2,
  tipDoc: Vec2,
): Bone {
  const local = docToLocal(parentRestLocal, originDoc);
  const ang = Math.atan2(tipDoc.y - originDoc.y, tipDoc.x - originDoc.x);
  return newBone(name, {
    parentId,
    x: local.x,
    y: local.y,
    rotation: localAngle(parentRestLocal, ang),
    length: distance(originDoc, tipDoc),
  });
}

type Tuple = [frame: number, dx: number, dy: number, deg: number, sx: number, sy: number];

function keyframes(doc: Doc, boneId: string, rows: Tuple[]): void {
  for (const [frame, dx, dy, deg, sx, sy] of rows) {
    const pose: Pose = { dx, dy, rotation: degToRad(deg), scaleX: sx, scaleY: sy };
    upsertKey(doc, boneId, frame, pose);
  }
}

const BODY_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, -6, 1.5, 1, 1.04],
  [12, 0, 0, 0, 1, 1],
  [18, 0, -6, -1.5, 1, 1.04],
  [23, 0, 0, 0, 1, 1],
];
const HEAD_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, 5, 1, 1],
  [12, 0, 0, -3, 1, 1],
  [18, 0, 0, 4, 1, 1],
  [23, 0, 0, 0, 1, 1],
];
/** Screen-right arm raises and waves. */
const ARM_R_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, -102, 1, 1],
  [12, 0, 0, -128, 1.05, 1],
  [18, 0, 0, -96, 1, 1],
  [23, 0, 0, 0, 1, 1],
];
const ARM_L_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, 8, 1, 1],
  [12, 0, 0, 2, 1, 1],
  [18, 0, 0, 10, 1, 1],
  [23, 0, 0, 0, 1, 1],
];
const LEG_L_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, -4, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, 0, 4, 1, 1],
  [23, 0, 0, 0, 1, 1],
];
const LEG_R_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, 4, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, 0, -4, 1, 1],
  [23, 0, 0, 0, 1, 1],
];

export function buildDemoDoc(variant: DemoVariant): Doc {
  if (variant === "parts") {
    const doc = createDoc({ name: "Mascote — partes para montar", width: 640, height: 640 });
    insertLayer(doc, newLayer("Arte", { image: DEMO_RASTER.sheet }));
    return doc;
  }

  const doc = createDoc({ name: "Mascote — exemplo animado", width: 640, height: 640, fps: 12, duration: 24 });

  const legL = insertLayer(doc, newLayer("Perna esquerda", { image: DEMO_RASTER.legL }));
  const legR = insertLayer(doc, newLayer("Perna direita", { image: DEMO_RASTER.legR }));
  const torso = insertLayer(doc, newLayer("Tronco", { image: DEMO_RASTER.torso }));
  const armL = insertLayer(doc, newLayer("Braço esquerdo", { image: DEMO_RASTER.armL }));
  const armR = insertLayer(doc, newLayer("Braço direito", { image: DEMO_RASTER.armR }));
  const head = insertLayer(doc, newLayer("Cabeça", { image: DEMO_RASTER.head }));

  const body = newBone("Corpo", {
    x: DEMO.torso.pelvis.x,
    y: DEMO.torso.pelvis.y,
    rotation: -Math.PI / 2,
    length: distance(DEMO.torso.pelvis, DEMO.torso.neck),
  });
  doc.bones.push(body);
  const bodyRest = restLocal(body);

  const bHead = boneBetween("Cabeça", body.id, bodyRest, DEMO.head.neck, {
    x: DEMO.head.cx,
    y: DEMO.head.cy - DEMO.head.ry,
  });
  const bArmL = boneBetween("Braço esquerdo", body.id, bodyRest, DEMO.armL.origin, DEMO.armL.end);
  const bArmR = boneBetween("Braço direito", body.id, bodyRest, DEMO.armR.origin, DEMO.armR.end);
  const bLegL = boneBetween("Perna esquerda", body.id, bodyRest, DEMO.legL.origin, DEMO.legL.end);
  const bLegR = boneBetween("Perna direita", body.id, bodyRest, DEMO.legR.origin, DEMO.legR.end);
  doc.bones.push(bHead, bArmL, bArmR, bLegL, bLegR);

  const bind = (layer: Layer, bone: Bone, pivot: Vec2) => {
    markPart(doc, layer.id, true);
    setLayerPivot(doc, layer.id, pivot);
    bindLayer(doc, layer.id, bone.id);
  };
  bind(torso, body, DEMO.torso.pelvis);
  bind(head, bHead, DEMO.head.neck);
  bind(armL, bArmL, DEMO.armL.origin);
  bind(armR, bArmR, DEMO.armR.origin);
  bind(legL, bLegL, DEMO.legL.origin);
  bind(legR, bLegR, DEMO.legR.origin);

  keyframes(doc, body.id, BODY_KEYS);
  keyframes(doc, bHead.id, HEAD_KEYS);
  keyframes(doc, bArmR.id, ARM_R_KEYS);
  keyframes(doc, bArmL.id, ARM_L_KEYS);
  keyframes(doc, bLegL.id, LEG_L_KEYS);
  keyframes(doc, bLegR.id, LEG_R_KEYS);

  return doc;
}
