/**
 * Procedural demo character ("original assets"): geometry + rig, pure data.
 * The raster painting lives in src/render/demoPaint.ts (DOM).
 */
import type { AnimationClip, Bone, Doc, Layer, Pose, Vec2 } from "./types";
import {
  addClip,
  bindLayer,
  createDoc,
  insertLayer,
  markPart,
  newBone,
  newLayer,
  setLayerPivot,
  upsertKey,
} from "./document";
import { degToRad, distance, docToLocal, localAngle, mul, restLocal } from "./transform";

export type DemoVariant = "rigged" | "parts" | "fight";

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

/**
 * Document-space rest geometry of the fighting-game fighter.
 * O lutador fica em pé, virado para a direita (pronto para lutar),
 * dentro do documento 640×640.
 */
export const FIGHT = {
  head: { cx: 380, cy: 166, rx: 30, ry: 28, neck: { x: 380, y: 200 } as Vec2 },
  hair: { cx: 380, cy: 140, rx: 34, ry: 13, quiff: { x: 26, y: -16 } as Vec2 },
  earL: { cx: 349, cy: 170, rx: 9, ry: 13 },
  earR: { cx: 411, cy: 170, rx: 9, ry: 13 },
  browL: { x1: 379, y1: 153, x2: 394, y2: 150 },
  browR: { x1: 399, y1: 150, x2: 414, y2: 153 },
  eyeL: { cx: 386, cy: 164 },
  eyeR: { cx: 401, cy: 164 },
  mouth: { x1: 381, y1: 180, x2: 405, y2: 179 },
  nose: { cx: 392, cy: 173 },
  collar: { x: 352, y: 197, w: 56, h: 18 },
  emblem: { cx: 380, cy: 254 },
  neck: { x: 371, y: 194, w: 18, h: 28 },
  torso: {
    x: 342,
    y: 196,
    w: 76,
    h: 140,
    neck: { x: 380, y: 200 } as Vec2,
    pelvis: { x: 380, y: 336 } as Vec2,
    shoulderL: { x: 350, y: 214 } as Vec2,
    shoulderR: { x: 410, y: 214 } as Vec2,
    hipL: { x: 360, y: 334 } as Vec2,
    hipR: { x: 400, y: 334 } as Vec2,
  },
  armL: { origin: { x: 350, y: 214 } as Vec2, end: { x: 328, y: 300 } as Vec2, width: 24 },
  armR: { origin: { x: 410, y: 214 } as Vec2, end: { x: 432, y: 300 } as Vec2, width: 24 },
  gloveL: { origin: { x: 328, y: 300 } as Vec2, end: { x: 306, y: 320 } as Vec2, width: 20 },
  gloveR: { origin: { x: 432, y: 300 } as Vec2, end: { x: 454, y: 320 } as Vec2, width: 20 },
  legL: { origin: { x: 360, y: 334 } as Vec2, end: { x: 356, y: 434 } as Vec2, width: 28 },
  legR: { origin: { x: 400, y: 334 } as Vec2, end: { x: 406, y: 434 } as Vec2, width: 28 },
  shoeL: { origin: { x: 356, y: 434 } as Vec2, end: { x: 336, y: 454 } as Vec2, width: 22 },
  shoeR: { origin: { x: 406, y: 434 } as Vec2, end: { x: 434, y: 454 } as Vec2, width: 22 },
} as const;

/** Raster ids referenced by the fighting-game demo document. */
export const FIGHT_RASTER = {
  head: "demo_raster_fight_head",
  hair: "demo_raster_fight_hair",
  browL: "demo_raster_fight_brow_l",
  browR: "demo_raster_fight_brow_r",
  eyeL: "demo_raster_fight_eye_l",
  eyeR: "demo_raster_fight_eye_r",
  mouth: "demo_raster_fight_mouth",
  earL: "demo_raster_fight_ear_l",
  earR: "demo_raster_fight_ear_r",
  collar: "demo_raster_fight_collar",
  emblem: "demo_raster_fight_emblem",
  torso: "demo_raster_fight_torso",
  armL: "demo_raster_fight_arm_l",
  armR: "demo_raster_fight_arm_r",
  gloveL: "demo_raster_fight_glove_l",
  gloveR: "demo_raster_fight_glove_r",
  legL: "demo_raster_fight_leg_l",
  legR: "demo_raster_fight_leg_r",
  shoeL: "demo_raster_fight_shoe_l",
  shoeR: "demo_raster_fight_shoe_r",
} as const;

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

/* ------------------------------------------------------------------ fight */

/** Idle: leve oscilação do tronco e braços (loop nos quadros 0-23). */
const FIGHT_BODY_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, -4, 1.5, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, -4, -1.5, 1, 1],
  [23, 0, 0, 0, 1, 1],
  [24, 0, 0, 0, 1, 1],
  [30, 6, 0, 5, 1, 1],
  [33, 4, 0, 2, 1, 1],
  [35, 0, 0, 0, 1, 1],
  [36, 0, 0, 0, 1, 1],
  [42, 0, -2, 0, 1, 1],
  [47, 0, 0, 0, 1, 1],
];
const FIGHT_HEAD_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, -3, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, 0, 3, 1, 1],
  [23, 0, 0, 0, 1, 1],
];
const FIGHT_ARM_L_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, -4, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, 0, 4, 1, 1],
  [23, 0, 0, 0, 1, 1],
  [36, 0, 0, 0, 1, 1],
  [42, 0, 0, 16, 1, 1],
  [47, 0, 0, 0, 1, 1],
];
const FIGHT_ARM_R_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [24, 0, 0, 0, 1, 1],
  [27, 0, 0, -24, 1, 1],
  [30, 0, 0, -62, 1, 1],
  [33, 0, 0, -30, 1, 1],
  [35, 0, 0, 0, 1, 1],
];
/** Soco: braço direito (ombro + cotovelo) se estende para a direita e retorna (quadros 24-35). */
const FIGHT_PUNCH_KEYS: Tuple[] = [
  [24, 0, 0, 0, 1, 1],
  [27, 0, 0, 12, 1, 1],
  [30, 0, 0, 48, 1, 1],
  [33, 0, 0, 22, 1, 1],
  [35, 0, 0, 0, 1, 1],
];
const FIGHT_HIP_L_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, -2, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, 0, 2, 1, 1],
  [23, 0, 0, 0, 1, 1],
];
const FIGHT_HIP_R_KEYS: Tuple[] = [
  [0, 0, 0, 0, 1, 1],
  [6, 0, 0, 2, 1, 1],
  [12, 0, 0, 0, 1, 1],
  [18, 0, 0, -2, 1, 1],
  [23, 0, 0, 0, 1, 1],
  [36, 0, 0, 0, 1, 1],
  [39, 0, 0, -30, 1, 1],
  [42, 0, 0, -56, 1, 1],
  [45, 0, 0, -24, 1, 1],
  [47, 0, 0, 0, 1, 1],
];
/** Chute: perna direita (quadril + joelho) sobe e retorna (quadros 36-47). */
const FIGHT_KICK_KEYS: Tuple[] = [
  [36, 0, 0, 0, 1, 1],
  [39, 0, 0, 18, 1, 1],
  [42, 0, 0, 52, 1, 1],
  [45, 0, 0, 26, 1, 1],
  [47, 0, 0, 0, 1, 1],
];

function buildFightDoc(): Doc {
  const doc = createDoc({ name: "Lutador — jogo de luta", width: 640, height: 640, fps: 12, duration: 48, loop: true });

  const legL = insertLayer(doc, newLayer("Perna esquerda", { image: FIGHT_RASTER.legL }));
  const shoeL = insertLayer(doc, newLayer("Tênis esquerdo", { image: FIGHT_RASTER.shoeL }));
  const legR = insertLayer(doc, newLayer("Perna direita", { image: FIGHT_RASTER.legR }));
  const shoeR = insertLayer(doc, newLayer("Tênis direito", { image: FIGHT_RASTER.shoeR }));
  const torso = insertLayer(doc, newLayer("Tronco", { image: FIGHT_RASTER.torso }));
  const collar = insertLayer(doc, newLayer("Colar", { image: FIGHT_RASTER.collar }));
  const emblem = insertLayer(doc, newLayer("Emblema", { image: FIGHT_RASTER.emblem }));
  const earL = insertLayer(doc, newLayer("Orelha esquerda", { image: FIGHT_RASTER.earL }));
  const earR = insertLayer(doc, newLayer("Orelha direita", { image: FIGHT_RASTER.earR }));
  const armL = insertLayer(doc, newLayer("Braço esquerdo", { image: FIGHT_RASTER.armL }));
  const gloveL = insertLayer(doc, newLayer("Luva esquerda", { image: FIGHT_RASTER.gloveL }));
  const armR = insertLayer(doc, newLayer("Braço direito", { image: FIGHT_RASTER.armR }));
  const gloveR = insertLayer(doc, newLayer("Luva direita (soco)", { image: FIGHT_RASTER.gloveR }));
  const head = insertLayer(doc, newLayer("Cabeça", { image: FIGHT_RASTER.head }));
  const hair = insertLayer(doc, newLayer("Cabelo", { image: FIGHT_RASTER.hair }));
  const browL = insertLayer(doc, newLayer("Sobrancelha esquerda", { image: FIGHT_RASTER.browL }));
  const browR = insertLayer(doc, newLayer("Sobrancelha direita", { image: FIGHT_RASTER.browR }));
  const eyeL = insertLayer(doc, newLayer("Olho esquerdo", { image: FIGHT_RASTER.eyeL }));
  const eyeR = insertLayer(doc, newLayer("Olho direito", { image: FIGHT_RASTER.eyeR }));
  const mouth = insertLayer(doc, newLayer("Boca", { image: FIGHT_RASTER.mouth }));

  const body = newBone("Corpo", {
    x: FIGHT.torso.pelvis.x,
    y: FIGHT.torso.pelvis.y,
    rotation: -Math.PI / 2,
    length: distance(FIGHT.torso.pelvis, FIGHT.torso.neck),
  });
  doc.bones.push(body);
  const bodyRest = restLocal(body);

  const bNeck = boneBetween("Pescoço", body.id, bodyRest, FIGHT.torso.neck, {
    x: FIGHT.head.cx,
    y: FIGHT.head.cy,
  });
  const bShoulderL = boneBetween("Ombro esquerdo", body.id, bodyRest, FIGHT.armL.origin, FIGHT.armL.end);
  const bElbowL = boneBetween("Cotovelo esquerdo", bShoulderL.id, mul(bodyRest, restLocal(bShoulderL)), FIGHT.gloveL.origin, FIGHT.gloveL.end);
  const bShoulderR = boneBetween("Ombro direito", body.id, bodyRest, FIGHT.armR.origin, FIGHT.armR.end);
  const bElbowR = boneBetween("Cotovelo direito", bShoulderR.id, mul(bodyRest, restLocal(bShoulderR)), FIGHT.gloveR.origin, FIGHT.gloveR.end);
  const bHipL = boneBetween("Quadril esquerdo", body.id, bodyRest, FIGHT.legL.origin, FIGHT.legL.end);
  const bKneeL = boneBetween("Joelho esquerdo", bHipL.id, mul(bodyRest, restLocal(bHipL)), FIGHT.shoeL.origin, FIGHT.shoeL.end);
  const bHipR = boneBetween("Quadril direito", body.id, bodyRest, FIGHT.legR.origin, FIGHT.legR.end);
  const bKneeR = boneBetween("Joelho direito", bHipR.id, mul(bodyRest, restLocal(bHipR)), FIGHT.shoeR.origin, FIGHT.shoeR.end);
  doc.bones.push(bNeck, bShoulderL, bElbowL, bShoulderR, bElbowR, bHipL, bKneeL, bHipR, bKneeR);

  const bind = (layer: Layer, bone: Bone, pivot: Vec2) => {
    markPart(doc, layer.id, true);
    setLayerPivot(doc, layer.id, pivot);
    bindLayer(doc, layer.id, bone.id);
  };
  bind(torso, body, FIGHT.torso.pelvis);
  bind(collar, body, { x: FIGHT.collar.x + FIGHT.collar.w / 2, y: FIGHT.collar.y + FIGHT.collar.h / 2 });
  bind(emblem, body, { x: FIGHT.emblem.cx, y: FIGHT.emblem.cy });
  bind(head, bNeck, FIGHT.torso.neck);
  bind(hair, bNeck, FIGHT.torso.neck);
  bind(earL, bNeck, FIGHT.torso.neck);
  bind(earR, bNeck, FIGHT.torso.neck);
  bind(browL, bNeck, FIGHT.torso.neck);
  bind(browR, bNeck, FIGHT.torso.neck);
  bind(eyeL, bNeck, FIGHT.torso.neck);
  bind(eyeR, bNeck, FIGHT.torso.neck);
  bind(mouth, bNeck, FIGHT.torso.neck);
  bind(armL, bShoulderL, FIGHT.armL.origin);
  bind(gloveL, bElbowL, FIGHT.gloveL.origin);
  bind(armR, bShoulderR, FIGHT.armR.origin);
  bind(gloveR, bElbowR, FIGHT.gloveR.origin);
  bind(legL, bHipL, FIGHT.legL.origin);
  bind(shoeL, bKneeL, FIGHT.shoeL.origin);
  bind(legR, bHipR, FIGHT.legR.origin);
  bind(shoeR, bKneeR, FIGHT.shoeR.origin);

  keyframes(doc, body.id, FIGHT_BODY_KEYS);
  keyframes(doc, bNeck.id, FIGHT_HEAD_KEYS);
  keyframes(doc, bShoulderL.id, FIGHT_ARM_L_KEYS);
  keyframes(doc, bShoulderR.id, FIGHT_ARM_R_KEYS);
  keyframes(doc, bElbowR.id, FIGHT_PUNCH_KEYS);
  keyframes(doc, bHipL.id, FIGHT_HIP_L_KEYS);
  keyframes(doc, bHipR.id, FIGHT_HIP_R_KEYS);
  keyframes(doc, bKneeR.id, FIGHT_KICK_KEYS);

  return doc;
}

export function buildDemoDoc(variant: DemoVariant): Doc {
  if (variant === "parts") {
    const doc = createDoc({ name: "Mascote — partes para montar", width: 640, height: 640 });
    insertLayer(doc, newLayer("Arte", { image: DEMO_RASTER.sheet }));
    return doc;
  }

  if (variant === "fight") {
    return buildFightDoc();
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
