import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { IncomingMessage, ServerResponse } from "http";
import type { ViteDevServer } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Plugin que serve a pasta docs/ (arquivos Markdown) diretamente em /docs/*
 * no servidor de desenvolvimento.
 *
 * Exemplo: http://localhost:5173/docs/introducao.md
 *
 * Mantém docs/ como única fonte da verdade (sem duplicar em public/).
 */
function docsPlugin() {
  const docsDir = path.resolve(__dirname, "docs");
  return {
    name: "creative-flow-docs",
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = req.url;
        if (!url || !url.startsWith("/docs/")) {
          return next();
        }

        const relative = url.slice("/docs/".length);

        // Segurança: impede path traversal (..) para fora da pasta docs/.
        const target = path.resolve(docsDir, relative);
        const docsDirWithSep = docsDir + path.sep;
        if (target !== docsDir && !target.startsWith(docsDirWithSep)) {
          res.statusCode = 403;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end("Acesso negado.");
          return;
        }

        fs.promises
          .readFile(target, "utf8")
          .then((content) => {
            res.setHeader("Content-Type", "text/markdown; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            res.end(content);
          })
          .catch(() => {
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.end("Arquivo não encontrado.");
          });
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), docsPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  // O servidor de desenvolvimento é acessado por um host de preview (proxy
  // *.e2b.app), além de localhost. Sem esta lista o Vite responde 403.
  server: {
    host: true,
    allowedHosts: [".e2b.app", "localhost", "127.0.0.1"],
  },
  // Arquivos .js e .css separados (sem vite-plugin-singlefile), permitindo
  // cache granular do navegador em conexões lentas.
  build: {
    assetsInlineLimit: 0,
  },
});
