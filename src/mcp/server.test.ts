import { describe, expect, it } from "vitest";
import { McpServer } from "./server";

describe("MCP server (Creative Flow 2D)", () => {
  const server = new McpServer();

  it("responde initialize com protocolo, capacidades e serverInfo", async () => {
    const res = await server.dispatch({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    expect(res?.jsonrpc).toBe("2.0");
    expect(res?.id).toBe(1);
    expect(res?.error).toBeUndefined();
    const result = res?.result as Record<string, unknown>;
    expect(result.protocolVersion).toBeDefined();
    expect((result.serverInfo as Record<string, unknown>).name).toBe("creative-flow-2d");
    expect((result.capabilities as Record<string, unknown>).tools).toBeDefined();
  });

  it("initialized é notificação e não devolve resposta", async () => {
    const res = await server.dispatch({ jsonrpc: "2.0", method: "initialized" });
    expect(res).toBeNull();
  });

  it("responde ping", async () => {
    const res = await server.dispatch({ jsonrpc: "2.0", id: 2, method: "ping" });
    expect(res?.error).toBeUndefined();
    expect(res?.result).toEqual({});
  });

  it("lista exatamente 10 ferramentas via tools/list", async () => {
    const res = await server.dispatch({ jsonrpc: "2.0", id: 3, method: "tools/list" });
    expect(res?.error).toBeUndefined();
    const tools = (res?.result as Record<string, unknown>).tools as Array<{ name: string }>;
    expect(Array.isArray(tools)).toBe(true);
    expect(tools.length).toBe(10);
    const names = tools.map((t) => t.name);
    for (const name of [
      "get_document_state",
      "get_canvas_snapshot",
      "create_layer",
      "draw_stroke",
      "create_bone",
      "bind_layer_to_bone",
      "set_keyframe",
      "render_frame",
      "export_project",
      "load_project",
    ]) {
      expect(names).toContain(name);
    }
    // Cada ferramenta deve ter inputSchema.
    for (const t of tools) {
      expect(t).toHaveProperty("name");
      expect(t).toHaveProperty("description");
      expect(t).toHaveProperty("inputSchema");
    }
  });

  it("retorna erro para método desconhecido", async () => {
    const res = await server.dispatch({ jsonrpc: "2.0", id: 4, method: "naoExiste" });
    expect(res?.error?.code).toBe(-32601);
    expect(typeof res?.error?.message).toBe("string");
  });

  it("get_document_state via tools/call retorna estado estruturado", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "get_document_state", arguments: {} },
    });
    expect(res?.error).toBeUndefined();
    const result = res?.result as Record<string, unknown>;
    expect(result.ok).toBe(true);
    expect(result).toHaveProperty("name");
    expect(result).toHaveProperty("width");
    expect(result).toHaveProperty("height");
    expect(result).toHaveProperty("fps");
    expect(result).toHaveProperty("duration");
    expect(result).toHaveProperty("mode");
    expect(result).toHaveProperty("step");
    expect(Array.isArray(result.layers)).toBe(true);
    expect(Array.isArray(result.bones)).toBe(true);
    expect(Array.isArray(result.animatedFrames)).toBe(true);
    expect(typeof result.frame).toBe("number");
    expect(typeof result.rasterCount).toBe("number");
  });

  it("valida argumentos obrigatórios de create_layer", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "create_layer", arguments: {} },
    });
    expect(res?.error?.code).toBe(-32603);
    expect(typeof res?.error?.message).toBe("string");
  });

  it("valida kind e points de draw_stroke", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "draw_stroke", arguments: { kind: "invalido", points: [] } },
    });
    expect(res?.error?.code).toBe(-32603);
    expect(typeof res?.error?.message).toBe("string");
  });

  it("valida boneId/frame/pose de set_keyframe", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: { name: "set_keyframe", arguments: { boneId: "nao_existe", frame: 0, pose: {} } },
    });
    expect(res?.error?.code).toBe(-32603);
    expect(typeof res?.error?.message).toBe("string");
  });

  it("export_project exige format válido", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: { name: "export_project", arguments: { format: "pdf" } },
    });
    expect(res?.error?.code).toBe(-32603);
    expect(typeof res?.error?.message).toBe("string");
  });

  it("load_project exige project", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "load_project", arguments: {} },
    });
    expect(res?.error?.code).toBe(-32603);
    expect(typeof res?.error?.message).toBe("string");
  });

  it("tools/call sem arguments não quebra (usa objeto vazio)", async () => {
    const res = await server.dispatch({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "get_document_state" },
    });
    expect(res?.error).toBeUndefined();
    expect((res?.result as Record<string, unknown>).ok).toBe(true);
  });
});
