/**
 * API REST do Creative Flow 2D.
 *
 * Espõe funcionalidades do editor para uso externo (scripts, ferramentas,
 * integrações). Roda como um processo Node independente do frontend Vite/React.
 *
 * Endpoints:
 *   GET    /api/project/state  - estado do documento
 *   POST   /api/export/godot   - exporta pacote Godot (ZIP como base64)
 *   POST   /api/import/png     - importa PNG como nova camada
 *   GET    /api/rasters        - lista rasters do documento
 *   POST   /api/animate        - gera chaves de animação a partir de descrição
 */
import express, { type Request, type Response } from "express";
import {
  getState,
  getRastersInfo,
  exportGodotZipData,
  importImageFromDataUrl,
  setMode,
  setFrame,
  keyPoseAtFrame,
} from "../store/store";
import type { Pose } from "../model/types";
import { sanitizeBaseName } from "../model/exportPlan";

const app = express();
app.use(express.json({ limit: "50mb" }));

/* ------------------------------------------------------------------ helpers */

function jsonOk(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ status: "ok", data });
}

function jsonErr(res: Response, error: string, status = 500): void {
  res.status(status).json({ status: "error", error });
}

/** Monta o estado serializável do documento a partir do store. */
function buildProjectState(): unknown {
  const s = getState();
  const doc = s.doc;

  const layers = doc.layers.map((l) => ({
    id: l.id,
    name: l.name,
    visible: l.visible,
    locked: l.locked,
    isPart: l.isPart,
    boneId: l.boneId,
    pivot: l.pivot,
    image: l.image,
    celCount: Object.keys(l.cels).length,
  }));

  const bones = doc.bones.map((b) => ({
    id: b.id,
    name: b.name,
    parentId: b.parentId,
    x: b.x,
    y: b.y,
    rotation: b.rotation,
    length: b.length,
  }));

  const keys = doc.anim.tracks.flatMap((t) =>
    t.keys.map((k) => ({
      boneId: t.boneId,
      frame: k.frame,
      dx: k.dx,
      dy: k.dy,
      rotation: k.rotation,
      scaleX: k.scaleX,
      scaleY: k.scaleY,
      easing: k.easing,
    })),
  );

  const clips = doc.anim.clips.map((c) => ({
    name: c.name,
    startFrame: c.startFrame,
    endFrame: c.endFrame,
    loop: c.loop,
  }));

  return {
    name: doc.name,
    width: doc.width,
    height: doc.height,
    frame: s.frame,
    fps: doc.anim.fps,
    duration: doc.anim.duration,
    loop: doc.anim.loop,
    mode: s.mode,
    step: s.step,
    playing: s.playing,
    activeLayerId: s.activeLayerId,
    activeBoneId: s.activeBoneId,
    layers,
    bones,
    keys,
    clips,
  };
}

/* --------------------------------------------------------------- GET /state */

app.get("/api/project/state", (_req: Request, res: Response): void => {
  try {
    jsonOk(res, buildProjectState());
  } catch (err) {
    jsonErr(res, err instanceof Error ? err.message : "Erro ao ler estado do projeto", 500);
  }
});

/* ------------------------------------------------------------ GET /rasters */

app.get("/api/rasters", (_req: Request, res: Response): void => {
  try {
    jsonOk(res, getRastersInfo());
  } catch (err) {
    jsonErr(res, err instanceof Error ? err.message : "Erro ao listar rasters", 500);
  }
});

/* -------------------------------------------------------- POST /export/godot */

app.post("/api/export/godot", async (_req: Request, res: Response): Promise<void> => {
  try {
    const zip = await exportGodotZipData();
    if (!zip) {
      jsonErr(res, "Falha ao gerar o pacote Godot.", 500);
      return;
    }
    const base = sanitizeBaseName(getState().doc.name);
    jsonOk(res, {
      name: `${base}_godot.zip`,
      size: zip.length,
      base64: Buffer.from(zip).toString("base64"),
      entries: [`${base}_godot_sheet.png`, `${base}_godot.json`, `${base}_godot.gd`],
    });
  } catch (err) {
    jsonErr(res, err instanceof Error ? err.message : "Erro ao exportar pacote Godot", 500);
  }
});

/* ----------------------------------------------------------- POST /import/png */

interface ImportPngBody {
  /** Data URL da imagem (ex: "data:image/png;base64,..."). Obrigatório. */
  dataUrl?: string;
  /** Nome sugerido para a nova camada. */
  name?: string;
}

app.post("/api/import/png", async (req: Request, res: Response): Promise<void> => {
  try {
    const { dataUrl, name } = req.body as ImportPngBody;
    if (!dataUrl || typeof dataUrl !== "string") {
      jsonErr(res, "O corpo da requisição deve conter 'dataUrl' (imagem PNG em data URL).", 400);
      return;
    }
    const result = await importImageFromDataUrl(dataUrl, name);
    jsonOk(res, result, 201);
  } catch (err) {
    jsonErr(
      res,
      err instanceof Error ? err.message : "Não foi possível importar a imagem PNG.",
      400,
    );
  }
});

/* ------------------------------------------------------------ POST /animate */

interface AnimateBody {
  /** Descrição livre da animação (ex: "fazer o personagem andar para a direita"). */
  description?: string;
}

function animateFromDescription(description: string): {
  keysAdded: number;
  bones: string[];
  frames: number;
  message: string;
} {
  const s = getState();
  const doc = s.doc;
  const bones = doc.bones;
  if (bones.length === 0) {
    throw new Error("Não há ossos no documento para animar.");
  }

  const d = description.toLowerCase();
  const total = doc.anim.duration;
  const last = total - 1;

  const isWalk = /andar|caminhar|walk/.test(d);
  const isPunch = /soco|punch/.test(d);
  const isKick = /chute|kick/.test(d);
  const isLeft = /esquerda|left/.test(d);
  const isIdle = /idle|parado|repouso/.test(d);

  // Garante modo animação e posição no quadro 0 antes de gravar chaves.
  setMode("anim");
  setFrame(0);

  const touchedBones = new Set<string>();
  let keysAdded = 0;

  const addKey = (boneId: string, frame: number, pose: Pose): void => {
    setFrame(frame);
    if (keyPoseAtFrame(boneId, pose, true)) {
      keysAdded += 1;
      touchedBones.add(boneId);
    }
  };

  const zeroPose: Pose = { dx: 0, dy: 0, rotation: 0, scaleX: 1, scaleY: 1 };

  if (isWalk || (!isPunch && !isKick && !isIdle)) {
    // Ciclo de caminhada simples: pernas alternadas + tronco sobe/desce.
    const body = bones.find((b) => b.name.toLowerCase().includes("corpo"));
    const hipL = bones.find((b) => b.name.toLowerCase().includes("esquerdo") && b.name.toLowerCase().includes("quadril"));
    const hipR = bones.find((b) => b.name.toLowerCase().includes("direito") && b.name.toLowerCase().includes("quadril"));
    const kneeL = bones.find((b) => b.name.toLowerCase().includes("esquerdo") && b.name.toLowerCase().includes("joelho"));
    const kneeR = bones.find((b) => b.name.toLowerCase().includes("direito") && b.name.toLowerCase().includes("joelho"));

    const dir = isLeft ? -1 : 1;
    const stepFrames = [0, Math.floor(total * 0.25), Math.floor(total * 0.5), Math.floor(total * 0.75), last];

    for (let i = 0; i < stepFrames.length; i++) {
      const f = stepFrames[i];
      const phase = (i % 2 === 0 ? 1 : -1) * dir;
      if (body) addKey(body.id, f, { ...zeroPose, dx: phase * 4, dy: i % 2 === 0 ? 0 : -2 });
      if (hipL) addKey(hipL.id, f, { ...zeroPose, rotation: phase * 0.15 });
      if (hipR) addKey(hipR.id, f, { ...zeroPose, rotation: -phase * 0.15 });
      if (kneeL) addKey(kneeL.id, f, { ...zeroPose, rotation: phase * 0.5 });
      if (kneeR) addKey(kneeR.id, f, { ...zeroPose, rotation: -phase * 0.5 });
    }
  }

  if (isPunch) {
    const shoulderR = bones.find((b) => b.name.toLowerCase().includes("direito") && b.name.toLowerCase().includes("ombro"));
    const elbowR = bones.find((b) => b.name.toLowerCase().includes("direito") && b.name.toLowerCase().includes("cotovelo"));
    const punchFrames = [0, Math.floor(total * 0.3), Math.floor(total * 0.5), Math.floor(total * 0.7), last];
    for (let i = 0; i < punchFrames.length; i++) {
      const f = punchFrames[i];
      const rot = i === 0 ? 0 : i === 1 ? -0.6 : i === 2 ? -1.3 : i === 3 ? -0.8 : 0;
      if (shoulderR) addKey(shoulderR.id, f, { ...zeroPose, rotation: rot });
      if (elbowR) addKey(elbowR.id, f, { ...zeroPose, rotation: i === 2 ? 1.2 : 0 });
    }
  }

  if (isKick) {
    const hipR = bones.find((b) => b.name.toLowerCase().includes("direito") && b.name.toLowerCase().includes("quadril"));
    const kneeR = bones.find((b) => b.name.toLowerCase().includes("direito") && b.name.toLowerCase().includes("joelho"));
    const kickFrames = [0, Math.floor(total * 0.25), Math.floor(total * 0.5), Math.floor(total * 0.75), last];
    for (let i = 0; i < kickFrames.length; i++) {
      const f = kickFrames[i];
      const hipRot = i === 0 ? 0 : i === 1 ? 0.4 : i === 2 ? 0.9 : i === 3 ? 0.3 : 0;
      const kneeRot = i === 0 ? 0 : i === 1 ? -0.8 : i === 2 ? -1.6 : i === 3 ? -0.6 : 0;
      if (hipR) addKey(hipR.id, f, { ...zeroPose, rotation: hipRot });
      if (kneeR) addKey(kneeR.id, f, { ...zeroPose, rotation: kneeRot });
    }
  }

  if (isIdle) {
    // Idle leve: respiração no tronco.
    const body = bones.find((b) => b.name.toLowerCase().includes("corpo"));
    for (let f = 0; f < total; f += Math.max(1, Math.floor(total / 6))) {
      if (body) addKey(body.id, f, { ...zeroPose, dy: f % 2 === 0 ? 0 : -2, scaleY: f % 2 === 0 ? 1 : 1.02 });
    }
  }

  const message = keysAdded > 0
    ? `${keysAdded} chave(s) criada(s) em ${touchedBones.size} osso(s).`
    : "Nenhuma chave criada: não foi possível mapear a descrição para ossos existentes.";

  return {
    keysAdded,
    bones: [...touchedBones],
    frames: total,
    message,
  };
}

app.post("/api/animate", async (req: Request, res: Response): Promise<void> => {
  try {
    const { description } = req.body as AnimateBody;
    if (!description || typeof description !== "string" || !description.trim()) {
      jsonErr(res, "O corpo da requisição deve conter 'description' (texto da animação).", 400);
      return;
    }
    const result = animateFromDescription(description.trim());
    jsonOk(res, result);
  } catch (err) {
    jsonErr(res, err instanceof Error ? err.message : "Erro ao gerar animação.", 500);
  }
});

/* ------------------------------------------------------------------ 404 */

app.use((_req: Request, res: Response): void => {
  jsonErr(res, "Endpoint não encontrado.", 404);
});

/* --------------------------------------------------------------- errors */

app.use(
  (err: Error, _req: Request, res: Response, _next: Function): void => {
    jsonErr(res, err.message, 500);
  },
);

export { app };
export type { ImportPngBody, AnimateBody };
