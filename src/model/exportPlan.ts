/**
 * Export layout math + a minimal store-only ZIP writer.
 * Pure module: no DOM, testable in Node.
 */

export interface SheetLayoutInput {
  frameCount: number;
  frameW: number;
  frameH: number;
  columns: number;
  padding: number;
}

export interface SheetPlacement {
  frame: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SheetLayout {
  cols: number;
  rows: number;
  frameW: number;
  frameH: number;
  padding: number;
  sheetW: number;
  sheetH: number;
  placements: SheetPlacement[];
}

export function autoColumns(frameCount: number): number {
  return Math.ceil(Math.sqrt(Math.max(1, Math.floor(frameCount))));
}

export function computeSheetLayout(input: SheetLayoutInput): SheetLayout {
  const count = Math.max(1, Math.floor(input.frameCount));
  const frameW = Math.max(1, Math.round(input.frameW));
  const frameH = Math.max(1, Math.round(input.frameH));
  const padding = Math.max(0, Math.round(input.padding));
  const cols = Math.min(count, Math.max(1, Math.round(input.columns) || 1));
  const rows = Math.ceil(count / cols);
  const placements: SheetPlacement[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    placements.push({
      frame: i,
      col,
      row,
      x: col * (frameW + padding),
      y: row * (frameH + padding),
      w: frameW,
      h: frameH,
    });
  }
  return {
    cols,
    rows,
    frameW,
    frameH,
    padding,
    sheetW: cols * frameW + (cols - 1) * padding,
    sheetH: rows * frameH + (rows - 1) * padding,
    placements,
  };
}

/* ------------------------------------------------------------------ CRC */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ------------------------------------------------------------------ ZIP */

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/** Store-only (uncompressed) ZIP. PNGs are already compressed. */
export function buildZip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const names = entries.map((e) => enc.encode(e.name));
  const crcs = entries.map((e) => crc32(e.data));
  const localOffsets: number[] = [];
  let localSize = 0;
  let centralSize = 0;
  entries.forEach((e, i) => {
    localSize += 30 + names[i].length + e.data.length;
    centralSize += 46 + names[i].length;
  });
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let off = 0;

  entries.forEach((e, i) => {
    const nameLen = names[i].length;
    localOffsets.push(off);
    view.setUint32(off, 0x04034b50, true);
    off += 4;
    view.setUint16(off, 20, true);
    off += 2;
    view.setUint16(off, 0x0800, true); // UTF-8 names
    off += 2;
    view.setUint16(off, 0, true); // store
    off += 2;
    view.setUint16(off, DOS_TIME, true);
    off += 2;
    view.setUint16(off, DOS_DATE, true);
    off += 2;
    view.setUint32(off, crcs[i], true);
    off += 4;
    view.setUint32(off, e.data.length, true);
    off += 4;
    view.setUint32(off, e.data.length, true);
    off += 4;
    view.setUint16(off, nameLen, true);
    off += 2;
    view.setUint16(off, 0, true);
    off += 2;
    out.set(names[i], off);
    off += nameLen;
    out.set(e.data, off);
    off += e.data.length;
  });

  const cdStart = off;
  entries.forEach((e, i) => {
    const nameLen = names[i].length;
    view.setUint32(off, 0x02014b50, true);
    off += 4;
    view.setUint16(off, 20, true);
    off += 2;
    view.setUint16(off, 20, true);
    off += 2;
    view.setUint16(off, 0x0800, true);
    off += 2;
    view.setUint16(off, 0, true);
    off += 2;
    view.setUint16(off, DOS_TIME, true);
    off += 2;
    view.setUint16(off, DOS_DATE, true);
    off += 2;
    view.setUint32(off, crcs[i], true);
    off += 4;
    view.setUint32(off, e.data.length, true);
    off += 4;
    view.setUint32(off, e.data.length, true);
    off += 4;
    view.setUint16(off, nameLen, true);
    off += 2;
    view.setUint16(off, 0, true);
    off += 2;
    view.setUint16(off, 0, true);
    off += 2;
    view.setUint16(off, 0, true);
    off += 2;
    view.setUint16(off, 0, true);
    off += 2;
    view.setUint32(off, 0, true);
    off += 4;
    view.setUint32(off, localOffsets[i], true);
    off += 4;
    out.set(names[i], off);
    off += nameLen;
  });
  const cdSize = off - cdStart;

  view.setUint32(off, 0x06054b50, true);
  off += 4;
  view.setUint16(off, 0, true);
  off += 2;
  view.setUint16(off, 0, true);
  off += 2;
  view.setUint16(off, entries.length, true);
  off += 2;
  view.setUint16(off, entries.length, true);
  off += 2;
  view.setUint32(off, cdSize, true);
  off += 4;
  view.setUint32(off, cdStart, true);
  off += 4;
  view.setUint16(off, 0, true);
  return out;
}

/* ------------------------------------------------------------------ ZIP reader */

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const METHOD_STORED = 0;

/** Encontra o registro EOCD (final do ZIP) escaneando a cauda do arquivo. */
function findEocd(view: DataView): number | null {
  const maxComment = 65535;
  const start = Math.max(0, view.byteLength - maxComment - 22);
  for (let i = view.byteLength - 22; i >= start; i--) {
    if (view.getUint32(i, true) === SIG_EOCD) return i;
  }
  return null;
}

/** Lê o conteúdo armazenado (sem compressão) de uma entrada a partir do cabeçalho local. */
function readLocalData(buffer: ArrayBuffer, localOffset: number, method: number, compSize: number): Uint8Array {
  const view = new DataView(buffer);
  let off = localOffset;
  if (view.getUint32(off, true) !== SIG_LOCAL) throw new Error("Cabeçalho local de ZIP inválido.");
  off += 4; // signature
  off += 2; // version needed
  off += 2; // flags
  off += 2; // method
  off += 2; // time
  off += 2; // date
  off += 4; // crc
  off += 4; // compressed size
  off += 4; // uncompressed size
  const nameLen = view.getUint16(off, true);
  off += 2;
  const extraLen = view.getUint16(off, true);
  off += 2;
  off += nameLen + extraLen;
  if (method !== METHOD_STORED) throw new Error(`Método de compactação ${method} não suportado.`);
  return new Uint8Array(buffer.slice(off, off + compSize));
}

/**
 * Lê um ZIP store-only (produzido por `buildZip`) e devolve um mapa nome → dados.
 * Lê apenas o diretório central e extrai os dados das entradas, o que permite
 * leitura parcial do arquivo (só as entradas necessárias precisam ser decodadas).
 */
export function readZipEntries(buffer: ArrayBuffer): Map<string, Uint8Array> {
  const view = new DataView(buffer);
  const eocd = findEocd(view);
  if (eocd === null) throw new Error("ZIP inválido: não encontrou o registro final (EOCD).");
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const entries = new Map<string, Uint8Array>();
  let off = cdOffset;
  const end = cdOffset + cdSize;
  while (off + 46 <= end) {
    if (view.getUint32(off, true) !== SIG_CENTRAL) break;
    off += 4; // signature
    off += 2; // version made by
    off += 2; // version needed
    off += 2; // flags
    const method = view.getUint16(off, true);
    off += 2;
    off += 2; // time
    off += 2; // date
    off += 4; // crc
    const compSize = view.getUint32(off, true);
    off += 4;
    off += 4; // uncompressed size
    const nameLen = view.getUint16(off, true);
    off += 2;
    const extraLen = view.getUint16(off, true);
    off += 2;
    off += 2; // comment length
    off += 2; // disk start
    off += 2; // internal attributes
    off += 4; // external attributes
    const localOffset = view.getUint32(off, true);
    off += 4;
    const name = new TextDecoder().decode(new Uint8Array(buffer, off, nameLen));
    off += nameLen + extraLen;
    entries.set(name, readLocalData(buffer, localOffset, method, compSize));
  }
  return entries;
}

/* -------------------------------------------------------------- naming */

export function sanitizeBaseName(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return base || "projeto";
}

export function frameFileName(index: number, total: number): string {
  const digits = Math.max(4, String(Math.max(0, total - 1)).length);
  return `frame_${String(index).padStart(digits, "0")}.png`;
}
