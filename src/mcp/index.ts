/**
 * Ponto de entrada do servidor MCP do Creative Flow 2D.
 *
 * Use `start()` para iniciar o servidor sobre stdio (JSON-RPC 2.0). Quando
 * este módulo é executado diretamente como script Node
 * (`node src/mcp/index.ts` ou `npx tsx src/mcp/index.ts`), o servidor inicia
 * automaticamente e começa a ler pedidos do stdin.
 *
 * Em ambientes de navegador (Vite) este módulo não inicia nada sozinho: basta
 * importar `server` ou chamar `start()` explicitamente.
 */
import { McpServer, start } from "./server";

// Instância compartilhada (útil para inspecionar as ferramentas expostas).
export const server = new McpServer();
export { start, McpServer };

// Inicia automaticamente apenas quando este arquivo é o ponto de entrada do processo Node.
if (
  typeof process !== "undefined" &&
  process.argv &&
  process.argv[1] &&
  /\bmcp\/index\.(?:ts|js|mjs)$/.test(String(process.argv[1]))
) {
  start();
}
