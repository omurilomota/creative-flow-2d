/**
 * Doc (de)serialisation + defensive normalisation for project files.
 * Raster images are handled separately by the store (they need the DOM).
 */
import { isEasing, type Bone, type Doc, type Key, type Layer, type RasterId, type Track, type Vec2 } from "./types";
import { DOC_VERSION, DEFAULT_EASING, LIMITS, ZERO_POSE } from "./types";
import { clamp, normalizeClips, uid } from "./document";

export const PROJECT_FORMAT = "creativeflow2d";
export const PROJECT_FORMAT_VERSION = 1;

/* ------------------------------------------------------------------ ZIP layout */

/** Nome do documento serializado dentro do pacote .cflow.zip. */
export const ZIP_DOC_NAME = "doc.json";
/** Pasta que guarda os rasters como PNG binário dentro do pacote .cflow.zip. */
export const ZIP_RASTERS_DIR = "rasters";
/** Metadados de colocação (x, y, w, h) de cada raster dentro do pacote .cflow.zip. */
export const ZIP_RASTERS_META = "rasters.json";

export interface SavedRaster {
  x: number;
  y: number;
  w: number;
  h: number;
  png: string;
}

export interface ProjectFile {
  format: string;
  formatVersion: number;
  savedAt: string;
  doc: Doc;
  rasters: Record<RasterId, SavedRaster>;
}

export function serializeDoc(doc: Doc): string {
  // Normalize clips defensively so the saved file always holds a valid clip list.
  const anim = { ...doc.anim, clips: normalizeClips(doc.anim.clips, doc.anim.duration) };
  return JSON.stringify({ ...doc, anim });
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

export function normalizeDoc(raw: unknown): Doc | null {
  if (!isObj(raw)) return null;
  const width = num(raw.width, NaN);
  const height = num(raw.height, NaN);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width <= 0 || height <= 0) return null;

  const usedIds = new Set<string>();
  const freshId = (prefix: string, candidate: unknown): string => {
    const c = typeof candidate === "string" && candidate.length > 0 ? candidate : "";
    if (c && !usedIds.has(c)) {
      usedIds.add(c);
      return c;
    }
    const n = uid(prefix);
    usedIds.add(n);
    return n;
  };

  const layers: Layer[] = [];
  if (Array.isArray(raw.layers)) {
    for (const item of raw.layers) {
      if (!isObj(item)) continue;
      // ignore junk entries that are not layer-like at all
      if (typeof item.id !== "string" && typeof item.name !== "string") continue;
      let pivot: Vec2 | null = null;
      if (isObj(item.pivot)) {
        pivot = { x: num(item.pivot.x, 0), y: num(item.pivot.y, 0) };
      }
      const cels: Record<string, RasterId> = {};
      if (isObj(item.cels)) {
        for (const [k, v] of Object.entries(item.cels)) {
          const f = Number(k);
          if (Number.isFinite(f) && f >= 0 && typeof v === "string") cels[String(Math.round(f))] = v;
        }
      }
      layers.push({
        id: freshId("l", item.id),
        name: str(item.name, "Camada").slice(0, 60),
        visible: item.visible !== false,
        locked: item.locked === true,
        isPart: item.isPart === true,
        boneId: typeof item.boneId === "string" ? item.boneId : null,
        pivot,
        image: typeof item.image === "string" ? item.image : null,
        cels,
      });
    }
  }

  const bones: Bone[] = [];
  if (Array.isArray(raw.bones)) {
    for (const item of raw.bones) {
      if (!isObj(item)) continue;
      bones.push({
        id: freshId("b", item.id),
        name: str(item.name, "Osso").slice(0, 60),
        parentId: typeof item.parentId === "string" ? item.parentId : null,
        x: num(item.x, 0),
        y: num(item.y, 0),
        rotation: num(item.rotation, 0),
        length: clamp(num(item.length, 80), 4, LIMITS.maxSize),
      });
    }
  }

  // Drop dangling / cyclic parents.
  const boneIds = new Set(bones.map((b) => b.id));
  for (const bone of bones) {
    if (bone.parentId && !boneIds.has(bone.parentId)) bone.parentId = null;
    let cur: Bone | undefined = bone;
    const seen = new Set<string>();
    let cyclic = false;
    let guard = 0;
    while (cur && cur.parentId && guard < 10_000) {
      if (seen.has(cur.id)) {
        cyclic = true;
        break;
      }
      seen.add(cur.id);
      cur = bones.find((b) => b.id === cur!.parentId);
      guard += 1;
    }
    if (cyclic || cur === bone) bone.parentId = null;
  }

  const rawAnim = isObj(raw.anim) ? raw.anim : {};
  const duration = clamp(Math.round(num(rawAnim.duration, 24)), LIMITS.minDuration, LIMITS.maxDuration);
  const maxFrame = duration - 1;
  const tracks: Track[] = [];
  if (Array.isArray(rawAnim.tracks)) {
    for (const item of rawAnim.tracks) {
      if (!isObj(item) || typeof item.boneId !== "string" || !boneIds.has(item.boneId)) continue;
      const byFrame = new Map<number, Key>();
      if (Array.isArray(item.keys)) {
        for (const k of item.keys) {
          if (!isObj(k)) continue;
          const f = Math.round(num(k.frame, NaN));
          if (!Number.isFinite(f) || f < 0 || f > maxFrame) continue;
          byFrame.set(f, {
            frame: f,
            dx: num(k.dx, 0),
            dy: num(k.dy, 0),
            rotation: num(k.rotation, 0),
            scaleX: num(k.scaleX, 1),
            scaleY: num(k.scaleY, 1),
            easing: isEasing(k.easing) ? k.easing : DEFAULT_EASING,
          });
        }
      }
      if (byFrame.size > 0) {
        tracks.push({ boneId: item.boneId, keys: [...byFrame.values()].sort((a, b) => a.frame - b.frame) });
      }
    }
  }

  // Layers bound to missing bones get detached.
  for (const layer of layers) {
    if (layer.boneId && !boneIds.has(layer.boneId)) layer.boneId = null;
  }

  return {
    version: DOC_VERSION,
    name: str(raw.name, "Sem título").slice(0, 60),
    width: clamp(Math.round(width), LIMITS.minSize, LIMITS.maxSize),
    height: clamp(Math.round(height), LIMITS.minSize, LIMITS.maxSize),
    layers,
    bones,
    anim: {
      fps: clamp(Math.round(num(rawAnim.fps, 12)), LIMITS.minFps, LIMITS.maxFps),
      duration,
      loop: rawAnim.loop !== false,
      tracks,
      clips: normalizeClips(rawAnim.clips, duration),
    },
  };
}

export function emptyPose(): Key {
  return { frame: 0, ...ZERO_POSE, easing: DEFAULT_EASING };
}

/**
 * Prepara o terreno para migrações futuras do schema do documento.
 *
 * Recebe um `Doc` já normalizado e a versão de origem do arquivo. Devolve o
 * `Doc` (possivelmente transformado) pronto para ser salvo na versão atual
 * (`PROJECT_FORMAT_VERSION`). Todos os blocos de migração devem ser
 * idempotentes: aplicar várias vezes não deve alterar o resultado, e nunca
 * devem descartar dados silenciosamente sem um bom motivo.
 *
 * Por enquanto (versão 1) não há transformações; a função existe para que
 * futuras versões do schema tenham um ponto de entrada único e testável.
 */
export function migrateDoc(doc: Doc, fromVersion: number): Doc {
  if (fromVersion >= PROJECT_FORMAT_VERSION) return doc;
  // Exemplo de migração futura (descomentar e adaptar quando o schema mudar):
  // if (fromVersion < 2) {
  //   doc.layers.forEach((layer) => {
  //     if (layer.someAntigoCampo) {
  //       layer.novoCampo = layer.someAntigoCampo;
  //     }
  //   });
  // }
  return doc;
}
