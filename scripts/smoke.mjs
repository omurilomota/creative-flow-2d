/**
 * End-to-end smoke test against the built single-file app (dist/index.html).
 * Usage: node scripts/smoke.mjs   (needs: npx playwright install chromium)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const dist = path.join(root, "dist", "index.html");
const out = path.join(root, ".smoke");
fs.mkdirSync(out, { recursive: true });
const html = fs.readFileSync(dist, "utf8");
const server = http.createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const problems = [];
const checks = [];
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") problems.push(`console.error: ${m.text()}`);
});
const check = (name, ok, extra = "") => {
  checks.push({ name, ok, extra });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
};
const shot = (name) => page.screenshot({ path: path.join(out, name) });
const mainCanvas = () => page.locator("main canvas");
const canvasData = () => page.evaluate(() => document.querySelector("main canvas").toDataURL());
const frameBadge = () => page.locator('div[title^="As ferramentas mudam"] b').first().innerText();
const layersHeader = async () => {
  const header = page.locator("section > header").filter({ hasText: "Camadas" }).first();
  const text = await header.innerText();
  const m = text.match(/\((\d+)\)/);
  return m ? Number(m[1]) : -1;
};
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

try {
  await page.goto(url);
  await page.waitForTimeout(1200);
  await shot("01-inicial.png");
  check("app carrega sem erros", problems.length === 0, problems.join(" | "));
  check("canvas principal presente", (await mainCanvas().count()) === 1);
  check("documento de exemplo com 6 camadas", (await layersHeader()) === 6, `camadas=${await layersHeader()}`);
  const initialPixels = await page.evaluate(() => {
    const c = document.querySelector("main canvas");
    const ctx = c.getContext("2d");
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 180) bright++;
    return bright;
  });
  check("mascote desenhado no canvas", initialPixels > 50, `amostras claras=${initialPixels}`);

  // --- Animation playback ------------------------------------------------
  const f0 = Number(await frameBadge());
  await page.locator('button[title^="Reproduzir"]').click();
  await page.waitForTimeout(900);
  const f1 = Number(await frameBadge());
  await shot("02-reproduzindo.png");
  await page.locator('button[title^="Reproduzir"]').click();
  check("reprodução avança quadros", f1 !== f0, `quadro ${f0} -> ${f1}`);
  const poseChanged = await page.evaluate(() => document.querySelector('div[title^="As ferramentas mudam"] b')?.textContent);
  check("quadro atual exibido", poseChanged !== undefined && poseChanged !== null);

  // --- Drawing, undo, redo ----------------------------------------------
  await page.keyboard.press("1");
  await page.waitForTimeout(400);
  const box = await mainCanvas().boundingBox();
  const beforeDraw = await canvasData();
  await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.42);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++) {
    await page.mouse.move(box.x + box.width * (0.42 + 0.012 * i), box.y + box.height * (0.42 + 0.006 * i), { steps: 2 });
  }
  await page.mouse.up();
  await page.waitForTimeout(300);
  const afterDraw = await canvasData();
  check("pincel altera os pixels do canvas", afterDraw !== beforeDraw);
  await shot("03-desenho.png");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  const afterUndo = await canvasData();
  check("desfazer restaura o desenho anterior", afterUndo === beforeDraw);
  await page.keyboard.press("Control+Shift+z");
  await page.waitForTimeout(300);
  check("refazer reaplica o traço", (await canvasData()) === afterDraw);
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(250);

  // --- Save / reopen project --------------------------------------------
  const [saveDl] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const savedPath = path.join(out, "projeto.cflow.json");
  await saveDl.saveAs(savedPath);
  const saved = JSON.parse(fs.readFileSync(savedPath, "utf8"));
  check("projeto salvo com estrutura completa", saved.format === "creativeflow2d" && saved.doc.layers.length === 6 && saved.doc.bones.length === 6 && saved.doc.anim.tracks.length === 6 && Object.keys(saved.rasters).length >= 6, `camadas=${saved.doc.layers.length} ossos=${saved.doc.bones.length} trilhas=${saved.doc.anim.tracks.length} rasters=${Object.keys(saved.rasters).length} chaves=${saved.doc.anim.tracks.reduce((n, t) => n + t.keys.length, 0)}`);
  check("chaves de pose preservadas", saved.doc.anim.tracks.every((t) => t.keys.length >= 5));

  await page.keyboard.press("2");
  await page.waitForTimeout(250);
  await page.locator('button[title="Nova camada"]').click();
  await page.waitForTimeout(250);
  check("nova camada adicionada", (await layersHeader()) === 7, `camadas=${await layersHeader()}`);
  await page.locator('input[type="file"][accept*=".cflow"]').setInputFiles(savedPath);
  await page.waitForTimeout(1200);
  check("projeto reaberto restaura as camadas", (await layersHeader()) === 6, `camadas=${await layersHeader()}`);
  await shot("04-reaberto.png");

  // --- Export: spritesheet + JSON, PNG, sequence ------------------------
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (cond, ms) => {
    const t0 = Date.now();
    while (!cond() && Date.now() - t0 < ms) await sleep(100);
    return cond();
  };
  await page.keyboard.press("6");
  await page.waitForTimeout(1500);
  await shot("05-exportar.png");

  downloads.length = 0;
  await page.getByRole("button", { name: /Exportar spritesheet \+ JSON/ }).click();
  await waitFor(() => downloads.length >= 2, 12000);
  const sheetDl = downloads.find((d) => d.suggestedFilename().endsWith("_sheet.png"));
  const jsonDl = downloads.find((d) => d.suggestedFilename().endsWith("_sheet.json"));
  check("spritesheet: PNG e JSON baixados", Boolean(sheetDl && jsonDl), downloads.map((d) => d.suggestedFilename()).join(", "));
  const sheetPng = path.join(out, "sheet.png");
  const sheetJson = path.join(out, "sheet.json");
  await sheetDl.saveAs(sheetPng);
  await jsonDl.saveAs(sheetJson);
  const sheet = fs.readFileSync(sheetPng);
  const meta = JSON.parse(fs.readFileSync(sheetJson, "utf8"));
  const dims = pngSize(sheet);
  check("spritesheet é um PNG válido", sheet.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  check(
    "spritesheet com dimensões e quadros corretos",
    dims.w === meta.sheet.width && dims.h === meta.sheet.height && meta.frames.length === 24,
    `${dims.w}x${dims.h}, quadros=${meta.frames.length}, grade=${meta.sheet.columns}x${meta.sheet.rows}`,
  );
  check(
    "espaçamento, fps e retângulos no JSON",
    meta.sheet.padding === 8 && meta.animation.fps === 12 && meta.frames[23].x === (23 % meta.sheet.columns) * (meta.frame.width + meta.sheet.padding) && meta.frames[23].y === Math.floor(23 / meta.sheet.columns) * (meta.frame.height + meta.sheet.padding) && meta.frames[7].index === 7,
    `padding=${meta.sheet.padding} fps=${meta.animation.fps} último=${JSON.stringify(meta.frames[23])}`,
  );

  // PNG of the current frame
  downloads.length = 0;
  await page.getByRole("button", { name: "PNG do quadro", exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /^Exportar PNG do quadro/ }).click();
  await waitFor(() => downloads.length >= 1, 10000);
  const pngDl = downloads.find((d) => d.suggestedFilename().endsWith(".png"));
  const framePng = path.join(out, "frame.png");
  await pngDl.saveAs(framePng);
  const frameBuf = fs.readFileSync(framePng);
  const frameDims = pngSize(frameBuf);
  check("PNG do quadro com dimensões do documento", frameDims.w === 640 && frameDims.h === 640, `${frameDims.w}x${frameDims.h} (${pngDl.suggestedFilename()})`);
  check(
    "PNG do quadro tem transparência (canto alfa 0)",
    await (async () => {
      const p2 = await context.newPage();
      await p2.goto("about:blank");
      const alpha = await p2.evaluate(async (b64) => {
        const img = new Image();
        img.src = "data:image/png;base64," + b64;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const cx = c.getContext("2d");
        cx.drawImage(img, 0, 0);
        const corner = cx.getImageData(2, 2, 1, 1).data[3];
        let opaque = 0;
        const all = cx.getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < all.length; i += 4 * 31) if (all[i] > 0) opaque++;
        return { corner, opaque };
      }, frameBuf.toString("base64"));
      await p2.close();
      return alpha.corner === 0 && alpha.opaque > 40;
    })(),
  );

  // Sequence of frames (.zip)
  downloads.length = 0;
  await page.getByRole("button", { name: "Sequência .zip", exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /^Exportar sequência/ }).click();
  await waitFor(() => downloads.length >= 1, 40000);
  const zipDl = downloads.find((d) => d.suggestedFilename().endsWith(".zip"));
  check("sequência .zip exportada", Boolean(zipDl));
  if (zipDl) {
    const zipPath = path.join(out, "frames.zip");
    await zipDl.saveAs(zipPath);
    const { execFileSync } = await import("node:child_process");
    const listing = execFileSync("unzip", ["-l", zipPath], { encoding: "utf8" });
    const names = listing.split("\n").filter((l) => l.includes("frame_"));
    check("sequência contém 24 PNGs nomeados", names.length === 24 && listing.includes("frame_0000.png") && listing.includes("frame_0023.png"), `entradas=${names.length}`);
    const test = execFileSync("unzip", ["-t", zipPath], { encoding: "utf8" });
    check("zip íntegro (unzip -t)", /No errors detected/.test(test));
  }

  // --- Import a PNG file as a layer -------------------------------------
  await page.keyboard.press("1");
  await page.waitForTimeout(300);
  const layersBeforeImport = await layersHeader();
  const pngInput = page.locator('input[type="file"][accept="image/*"]').first();
  await pngInput.setInputFiles(framePng);
  await page.waitForTimeout(900);
  await shot("05b-png-importado.png");
  check("PNG importado como nova camada", (await layersHeader()) === layersBeforeImport + 1, `camadas ${layersBeforeImport} -> ${await layersHeader()}`);
  const afterImport = await page.locator("section > header").filter({ hasText: "Camadas" }).first().locator("xpath=..").innerText();
  check("camada importada recebe o nome do arquivo", /frame/.test(afterImport), afterImport.replace(/\n/g, " ").slice(0, 140));
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(400);
  check("desfazer a importação remove a camada", (await layersHeader()) === layersBeforeImport, `camadas=${await layersHeader()}`);

  // --- Example: exploded parts -> separate head -------------------------
  await page.getByRole("button", { name: /Exemplos/ }).click();
  await page.getByRole("button", { name: /Partes para montar/ }).click();
  await page.waitForTimeout(900);
  await page.keyboard.press("2");
  await page.waitForTimeout(400);
  await page.keyboard.press("f");
  await page.waitForTimeout(400);
  await shot("06-partes.png");
  check("exemplo de partes tem 1 camada", (await layersHeader()) === 1, `camadas=${await layersHeader()}`);
  const pb = await mainCanvas().boundingBox();
  const zoom = Math.min((pb.width - 96) / 640, (pb.height - 96) / 640);
  const panX = Math.round((pb.width - 640 * zoom) / 2);
  const panY = Math.round((pb.height - 640 * zoom) / 2);
  const toScreen = (x, y) => ({ x: pb.x + panX + x * zoom, y: pb.y + panY + y * zoom });
  const a = toScreen(30, 14);
  const b = toScreen(172, 162);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await shot("07-selecao.png");
  await page.getByRole("button", { name: "Separar em nova camada" }).first().click();
  await page.waitForTimeout(500);
  await shot("08-separado.png");
  check("separar seleção cria nova camada", (await layersHeader()) === 2, `camadas=${await layersHeader()}`);
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("desfazer separação restaura a camada única", (await layersHeader()) === 1, `camadas=${await layersHeader()}`);

  // --- New document dialog ----------------------------------------------
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  await page.waitForTimeout(300);
  await shot("09-novo.png");
  await page.getByRole("button", { name: /640 × 640/ }).click();
  await page.getByRole("button", { name: /Criar documento/ }).click();
  await page.waitForTimeout(700);
  const headerText = await page.getByRole("banner").innerText();
  check("novo documento 640x640 criado", /640×640 px/.test(headerText) && (await layersHeader()) === 1, headerText.replace(/\n/g, " | ").slice(0, 160));
  await shot("10-novo-criado.png");

  check("nenhum erro de JavaScript durante o fluxo", problems.length === 0, problems.join(" | "));
} catch (err) {
  problems.push(`script: ${err.message}`);
  console.log("FAIL script — " + err.message);
  try {
    await shot("erro.png");
  } catch {}
} finally {
  await browser.close();
  server.close();
}
const failed = checks.filter((c) => !c.ok).length + (problems.length ? 1 : 0);
console.log(`\nResumo: ${checks.filter((c) => c.ok).length}/${checks.length} verificações ok, ${problems.length} problema(s).`);
if (problems.length) console.log(problems.join("\n"));
process.exit(failed ? 1 : 0);
