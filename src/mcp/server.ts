/**
 * Servidor MCP (Model Context Protocol) mínimo sobre stdio (JSON-RPC 2.0).
 *
 * Expõe o Creative Flow 2D como um servidor que agentes de IA podem chamar.
 * Cada linha do stdin é um pedido JSON-RPC 2.0; as respostas vão ao stdout.
 * Apenas mensagens MCP são escritas no stdout (nunca console.log).
 */

import { getState } from "../store/store";
import {
  mcpBindLayerToBone,
  mcpCreateBone,
  mcpCreateLayer,
  mcpDrawStroke,
  mcpExportProject,
  mcpGetDocumentState,
  mcpLoadProject,
  mcpSetKeyframe,
  type ExportKind,
  type McpPoseChannel,
  type McpStrokeParams,
} from "../store/store";
import type { Easing } from "../model/types";
import type { ProjectFile } from "../model/serialize";
import { renderFrameToCanvas } from "../render/render";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Json;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: Json;
  error?: { code: number; message: string; data?: Json };
}

const SERVER_NAME = "creative-flow-2d";
const SERVER_VERSION = "0.1.0";
const PROTOCOL_VERSION = "2025-06-12";

interface ToolHandler {
  name: string;
  description: string;
  inputSchema: Json;
  call: (params: Json) => Promise<unknown> | unknown;
}

const TOOLS: ToolHandler[] = [
  {
    name: "get_document_state",
    description: "Retorna o estado atual do documento: camadas, ossos, chaves, frame, FPS, duração, modo e step.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    call: () => mcpGetDocumentState(),
  },
  {
    name: "get_canvas_snapshot",
    description: "Retorna uma representação do quadro atual (PNG em data URL + descrição textual).",
    inputSchema: {
      type: "object",
      properties: {
        frame: { type: "number", description: "Quadro (padrão: quadro atual)." },
        scale: { type: "number", description: "Escala de renderização (padrão: 1)." },
      },
      additionalProperties: false,
    },
    call: (params) => renderFrameResult(params as { frame?: number; scale?: number } | undefined),
  },
  {
    name: "create_layer",
    description: "Cria uma nova camada com o nome informado.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: { name: { type: "string", description: "Nome da camada." } },
      additionalProperties: false,
    },
    call: (params) => {
      const p = params as { name?: unknown } | undefined;
      if (!p || typeof p.name !== "string") throw new Error("O parâmetro 'name' (string) é obrigatório.");
      return mcpCreateLayer(p.name);
    },
  },
  {
    name: "draw_stroke",
    description: "Desenha um traço (pincel, lápis, borracha, linha, retângulo ou círculo) em uma camada.",
    inputSchema: {
      type: "object",
      required: ["kind", "points"],
      properties: {
        layerId: { type: "string", description: "Camada alvo (padrão: camada ativa)." },
        frame: { type: "number", description: "Quadro alvo (padrão: quadro atual)." },
        kind: { type: "string", enum: ["brush", "pencil", "eraser", "line", "rect", "circle"] },
        points: {
          type: "array",
          description: "Pontos do traço. brush/pencil: caminho; line/rect/circle: dois pontos (início, fim).",
          items: {
            type: "object",
            required: ["x", "y"],
            properties: { x: { type: "number" }, y: { type: "number" } },
          },
        },
        color: { type: "string", description: "Cor no formato #RRGGBB (padrão: cor atual)." },
        size: { type: "number", description: "Espessura/tamanho do traço (padrão: tamanho da ferramenta)." },
      },
      additionalProperties: false,
    },
    call: (params) => {
      const p = params as unknown as McpStrokeParams | undefined;
      if (!p) throw new Error("arguments é obrigatório.");
      if (typeof p.kind !== "string") throw new Error("O parâmetro 'kind' é obrigatório.");
      const validKinds: string[] = ["brush", "pencil", "eraser", "line", "rect", "circle"];
      if (!validKinds.includes(p.kind)) {
        throw new Error(`kind inválido: ${p.kind}. Use: ${validKinds.join(", ")}.`);
      }
      if (!Array.isArray(p.points) || p.points.length === 0) {
        throw new Error("points deve ser um array não vazio de {x, y}.");
      }
      for (const pt of p.points) {
        if (!pt || typeof pt.x !== "number" || typeof pt.y !== "number" || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
          throw new Error("Cada ponto de points deve ter x e y numéricos finitos.");
        }
      }
      if (p.size !== undefined && (typeof p.size !== "number" || !Number.isFinite(p.size) || p.size <= 0)) {
        throw new Error("size deve ser um número positivo.");
      }
      if (p.frame !== undefined && (typeof p.frame !== "number" || !Number.isFinite(p.frame))) {
        throw new Error("frame deve ser um número.");
      }
      if (p.color !== undefined && typeof p.color !== "string") throw new Error("color deve ser uma string.");
      if (p.layerId !== undefined && typeof p.layerId !== "string") throw new Error("layerId deve ser uma string.");
      return mcpDrawStroke(p);
    },
  },
  {
    name: "create_bone",
    description: "Cria um osso com origem (x, y), rotação, comprimento e pai opcional.",
    inputSchema: {
      type: "object",
      required: ["x", "y"],
      properties: {
        name: { type: "string", description: "Nome do osso (padrão: Osso 1, Osso 2…)." },
        x: { type: "number", description: "Origem X em coordenadas do documento." },
        y: { type: "number", description: "Origem Y em coordenadas do documento." },
        rotation: { type: "number", description: "Rotação em radianos (padrão: 0)." },
        length: { type: "number", description: "Comprimento (padrão: 80, mínimo 4)." },
        parentId: { type: "string", description: "ID do osso pai (opcional)." },
      },
      additionalProperties: false,
    },
    call: (params) => {
      const p = params as {
        name?: unknown;
        x?: unknown;
        y?: unknown;
        rotation?: unknown;
        length?: unknown;
        parentId?: unknown;
      } | undefined;
      if (!p) throw new Error("arguments é obrigatório.");
      if (typeof p.x !== "number" || !Number.isFinite(p.x)) throw new Error("O parâmetro 'x' (número) é obrigatório.");
      if (typeof p.y !== "number" || !Number.isFinite(p.y)) throw new Error("O parâmetro 'y' (número) é obrigatório.");
      if (p.name !== undefined && typeof p.name !== "string") throw new Error("name deve ser uma string.");
      if (p.rotation !== undefined && (typeof p.rotation !== "number" || !Number.isFinite(p.rotation))) {
        throw new Error("rotation deve ser um número.");
      }
      if (p.length !== undefined && (typeof p.length !== "number" || !Number.isFinite(p.length))) {
        throw new Error("length deve ser um número.");
      }
      if (p.parentId !== undefined && p.parentId !== null && typeof p.parentId !== "string") {
        throw new Error("parentId deve ser uma string ou null.");
      }
      return mcpCreateBone({
        name: p.name,
        x: p.x,
        y: p.y,
        rotation: p.rotation,
        length: p.length,
        parentId: p.parentId ?? null,
      });
    },
  },
  {
    name: "bind_layer_to_bone",
    description: "Vincula uma camada a um osso (passe boneId null para desvincular).",
    inputSchema: {
      type: "object",
      required: ["layerId", "boneId"],
      properties: {
        layerId: { type: "string", description: "ID da camada." },
        boneId: { type: "string", description: "ID do osso." },
      },
      additionalProperties: false,
    },
    call: (params) => {
      const p = params as { layerId?: unknown; boneId?: unknown } | undefined;
      if (!p || typeof p.layerId !== "string") throw new Error("O parâmetro 'layerId' (string) é obrigatório.");
      if (typeof p.boneId !== "string") throw new Error("O parâmetro 'boneId' (string) é obrigatório.");
      return mcpBindLayerToBone(p.layerId, p.boneId);
    },
  },
  {
    name: "set_keyframe",
    description: "Grava uma chave de pose em um quadro específico para um osso (modo Animação).",
    inputSchema: {
      type: "object",
      required: ["boneId", "frame", "pose"],
      properties: {
        boneId: { type: "string", description: "ID do osso." },
        frame: { type: "number", description: "Quadro da chave." },
        pose: {
          type: "object",
          description: "Offsets da pose relativa ao repouso.",
          properties: { dx: { type: "number" }, dy: { type: "number" }, rotation: { type: "number" }, scaleX: { type: "number" }, scaleY: { type: "number" } },
          additionalProperties: false,
        },
        easing: { type: "string", enum: ["linear", "ease-in", "ease-out", "ease-in-out", "step"] },
      },
      additionalProperties: false,
    },
    call: (params) => {
      const p = params as { boneId?: unknown; frame?: unknown; pose?: unknown; easing?: unknown } | undefined;
      if (!p || typeof p.boneId !== "string") throw new Error("O parâmetro 'boneId' (string) é obrigatório.");
      if (typeof p.frame !== "number" || !Number.isFinite(p.frame)) throw new Error("O parâmetro 'frame' (número) é obrigatório.");
      if (!p.pose || typeof p.pose !== "object" || Array.isArray(p.pose)) throw new Error("O parâmetro 'pose' (objeto) é obrigatório.");
      const pose = p.pose as { dx?: unknown; dy?: unknown; rotation?: unknown; scaleX?: unknown; scaleY?: unknown };
      for (const ch of ["dx", "dy", "rotation", "scaleX", "scaleY"] as const) {
        const v = pose[ch];
        if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) {
          throw new Error(`pose.${ch} deve ser um número.`);
        }
      }
      if (p.easing !== undefined && typeof p.easing !== "string") throw new Error("easing deve ser uma string.");
      return mcpSetKeyframe({ boneId: p.boneId, frame: p.frame, pose: pose as McpPoseChannel, easing: p.easing as Easing });
    },
  },
  {
    name: "render_frame",
    description: "Renderiza um quadro específico e retorna imagem (PNG em data URL) + descrição.",
    inputSchema: {
      type: "object",
      properties: {
        frame: { type: "number", description: "Quadro (padrão: quadro atual)." },
        scale: { type: "number", description: "Escala de renderização (padrão: 1)." },
        mode: { type: "string", enum: ["rest", "anim"], description: "Modo de renderização (padrão: modo atual)." },
      },
      additionalProperties: false,
    },
    call: (params) => {
      const p = params as { frame?: unknown; scale?: unknown; mode?: unknown } | undefined;
      if (p && p.frame !== undefined && (typeof p.frame !== "number" || !Number.isFinite(p.frame))) {
        throw new Error("frame deve ser um número.");
      }
      if (p && p.scale !== undefined && (typeof p.scale !== "number" || !Number.isFinite(p.scale) || p.scale <= 0)) {
        throw new Error("scale deve ser um número positivo.");
      }
      if (p && p.mode !== undefined && !["rest", "anim"].includes(p.mode as string)) {
        throw new Error("mode deve ser 'rest' ou 'anim'.");
      }
      return renderFrameResult({ frame: p?.frame as number | undefined, scale: p?.scale as number | undefined });
    },
  },
  {
    name: "export_project",
    description: "Exporta o projeto (PNG, spritesheet, sequência ou pacote Godot) como data URL base64.",
    inputSchema: {
      type: "object",
      required: ["format"],
      properties: {
        format: { type: "string", enum: ["png", "sheet", "sequence", "godot"] },
        frame: { type: "number", description: "Quadro (só PNG)." },
        scale: { type: "number", description: "Escala de renderização." },
        columns: { type: "number", description: "Colunas da grade (sheet/godot)." },
        padding: { type: "number", description: "Preenchimento entre quadros (sheet/godot)." },
        trim: { type: "boolean", description: "Corta cada frame ao conteúdo (sheet/godot)." },
      },
      additionalProperties: false,
    },
    call: async (params) => {
      const p = params as {
        format?: unknown;
        frame?: unknown;
        scale?: unknown;
        columns?: unknown;
        padding?: unknown;
        trim?: unknown;
      } | undefined;
      if (!p || typeof p.format !== "string") throw new Error("O parâmetro 'format' (string) é obrigatório.");
      if (!["png", "sheet", "sequence", "godot"].includes(p.format)) {
        throw new Error(`format inválido: ${p.format}. Use: png, sheet, sequence, godot.`);
      }
      if (p.frame !== undefined && (typeof p.frame !== "number" || !Number.isFinite(p.frame))) throw new Error("frame deve ser um número.");
      if (p.scale !== undefined && (typeof p.scale !== "number" || !Number.isFinite(p.scale) || p.scale <= 0)) {
        throw new Error("scale deve ser um número positivo.");
      }
      if (p.columns !== undefined && (typeof p.columns !== "number" || !Number.isFinite(p.columns) || p.columns < 1)) {
        throw new Error("columns deve ser um número >= 1.");
      }
      if (p.padding !== undefined && (typeof p.padding !== "number" || !Number.isFinite(p.padding) || p.padding < 0)) {
        throw new Error("padding deve ser um número >= 0.");
      }
      if (p.trim !== undefined && typeof p.trim !== "boolean") throw new Error("trim deve ser booleano.");
      return mcpExportProject({
        format: p.format as ExportKind,
        frame: p.frame as number,
        scale: p.scale as number,
        columns: p.columns as number,
        padding: p.padding as number,
        trim: p.trim as boolean,
      });
    },
  },
  {
    name: "load_project",
    description: "Carrega um projeto .cflow.json (objeto JSON do documento + rasters).",
    inputSchema: {
      type: "object",
      required: ["project"],
      properties: {
        project: {
          type: "object",
          description: "Conteúdo do arquivo .cflow.json (documento + rasters em data URL).",
        },
      },
      additionalProperties: false,
    },
    call: async (params) => {
      const p = params as { project?: unknown } | undefined;
      if (!p || p.project === undefined || p.project === null) {
        throw new Error("O parâmetro 'project' (objeto do projeto) é obrigatório.");
      }
      if (typeof p.project !== "object") throw new Error("project deve ser um objeto JSON.");
      return mcpLoadProject(p.project as ProjectFile);
    },
  },
];

function renderFrameResult(p: { frame?: number; scale?: number } = {}): Json {
  const st = getState();
  const doc = st.doc;
  const duration = Math.max(1, doc.anim.duration);
  const frame = Math.max(0, Math.min(duration - 1, Math.floor(typeof p.frame === "number" && Number.isFinite(p.frame) ? p.frame : st.frame)));
  const scale =
    typeof p.scale === "number" && Number.isFinite(p.scale) && p.scale > 0 ? p.scale : 1;
  const canvas = renderFrameToCanvas(doc, st.rasters, frame, { scale });
  const dataUrl = canvas.toDataURL("image/png");
  return {
    ok: true,
    frame,
    totalFrames: duration,
    fps: doc.anim.fps,
    mode: st.mode,
    width: canvas.width,
    height: canvas.height,
    mime: "image/png",
    dataUrl,
    description: `Quadro ${frame} de ${duration} (${canvas.width}×${canvas.height}, modo ${st.mode}, fundo transparente).`,
  };
}

export class McpServer {
  private readonly tools = new Map<string, ToolHandler>();
  private running = false;
  private pending: Promise<void> | null = null;

  constructor() {
    for (const tool of TOOLS) this.tools.set(tool.name, tool);
  }

  /** Lista as ferramentas expostas (método MCP tools/list). */
  listTools(): { tools: Array<{ name: string; description: string; inputSchema: Json }> } {
    return {
      tools: [...this.tools.values()].map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
    };
  }

  /** Chama uma ferramenta por nome (método MCP tools/call). */
  async callTool(name: string, params: Json): Promise<Json> {
    const tool = this.tools.get(name);
    if (!tool) throw new Error(`Ferramenta desconhecida: ${name}`);
    if (params === undefined || params === null) params = {};
    if (typeof params !== "object" || Array.isArray(params)) throw new Error("arguments deve ser um objeto.");
    return (await tool.call(params)) as Json;
  }

  /** Processa um pedido JSON-RPC 2.0 e devolve a resposta (ou null para notificações). */
  async dispatch(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    const id = req.id ?? null;
    if (!req.method || typeof req.method !== "string") {
      return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid Request" } };
    }
    try {
      if (req.method === "initialize") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
          },
        };
      }
      if (req.method === "initialized") return null; // notificação: sem resposta
      if (req.method === "ping") return { jsonrpc: "2.0", id, result: {} };
      if (req.method === "tools/list") return { jsonrpc: "2.0", id, result: this.listTools() };
      if (req.method === "tools/call") {
        const p = req.params as { name?: unknown; arguments?: unknown } | undefined;
        if (!p || typeof p !== "object") throw new Error("params deve ser um objeto.");
        const toolName = p.name;
        const args = p.arguments ?? {};
        if (typeof toolName !== "string") throw new Error("O parâmetro 'name' da ferramenta é obrigatório.");
        if (args && typeof args !== "object") throw new Error("O parâmetro 'arguments' deve ser um objeto.");
        const result = (await this.callTool(toolName, args as Json)) as Json;
        // Resultados ok:false viram erro JSON-RPC (estruturado e gracioso).
        if (result && typeof result === "object" && !Array.isArray(result) && (result as { ok?: boolean }).ok === false) {
          throw new Error((result as { error?: string }).error || "Falha na ferramenta.");
        }
        return { jsonrpc: "2.0", id, result };
      }
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Método não encontrado: ${req.method}` } };
    } catch (e) {
      return { jsonrpc: "2.0", id, error: { code: -32603, message: e instanceof Error ? e.message : String(e) } };
    }
  }

  /** Inicia o servidor sobre stdio (process.stdin/process.stdout). */
  startStdio(): void {
    if (typeof process === "undefined" || !process.stdin || !process.stdout) {
      throw new Error("O servidor MCP requer stdio (process.stdin/process.stdout).");
    }
    if (this.running) return;
    this.running = true;
    process.stdin.setEncoding("utf8");
    let buffer = "";
    const onData = (chunk: string) => {
      buffer += chunk;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        if (line.trim()) this.processLine(line);
      }
    };
    process.stdin.on("data", onData);
    process.stdin.on("close", () => {
      this.running = false;
      process.exit(0);
    });
  }

  private processLine(line: string): void {
    this.pending = (this.pending ?? Promise.resolve()).then(async () => {
      let req: JsonRpcRequest;
      try {
        req = JSON.parse(line);
      } catch {
        return; // erro de parse sem id conhecível: não responde
      }
      const response = await this.dispatch(req);
      if (response) {
        process.stdout.write(JSON.stringify(response) + "\n");
      }
    });
  }
}

export function start(): void {
  const server = new McpServer();
  server.startStdio();
}
