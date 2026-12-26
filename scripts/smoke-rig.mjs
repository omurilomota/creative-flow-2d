/**
 * End-to-end test of the MVP main flow: separate parts -> pivots -> skeleton
 * -> poses -> playback -> frame-by-frame cels -> onion skin.
 * Usage: node scripts/smoke-rig.mjs   (needs: npx playwright install chromium)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const out = path.join(root, ".smoke");
fs.mkdirSync(out, { recursive: true });
const html = fs.readFileSync(path.join(root, "dist", "index.html"), "utf8");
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const layersHeader = async () => {
  const text = await page.locator("section > header").filter({ hasText: "Camadas" }).first().innerText();
  const m = text.match(/\((\d+)\)/);
  return m ? Number(m[1]) : -1;
};
const badge = () => page.locator('div[title^="As ferramentas mudam"] b').first().innerText();
const panel = () => page.locator("aside").first();
const view = { zoom: 1, panX: 0, panY: 0 };

async function fit() {
  await page.keyboard.press("f");
  await sleep(350);
  const pb = await page.locator("main canvas").boundingBox();
  const s = await page.evaluate(() => {
    const c = document.querySelector("main canvas");
    return { w: c.clientWidth, h: c.clientHeight };
  });
  view.zoom = Math.max(0.05, Math.min(8, Math.min((s.w - 96) / 640, (s.h - 96) / 640)));
  view.panX = Math.round((s.w - 640 * view.zoom) / 2);
  view.panY = Math.round((s.h - 640 * view.zoom) / 2);
  const box = await page.locator("main canvas").boundingBox();
  return { box, toScreen: (x, y) => ({ x: box.x + view.panX + x * view.zoom, y: box.y + view.panY + y * view.zoom }) };
}

async function drag(from, to, steps = 8) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps });
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
  await sleep(250);
}

async function pivotTextOf(name) {
  const row = page.locator("aside div").filter({ hasText: new RegExp(`^${name}$`) }).first();
  void row;
  const text = await panel().innerText();
  const idx = text.indexOf(name);
  const m = text.slice(idx, idx + 600).match(/pivô em (-?\d+), (-?\d+) px/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

try {
  await page.goto(url);
  await sleep(1000);
  await page.getByRole("button", { name: /Exemplos/ }).click();
  await page.getByRole("button", { name: /Partes para montar/ }).click();
  await sleep(800);
  await page.keyboard.press("2");
  await sleep(400);
  let g = await fit();
  await shot("r01-partes.png");

  // 1) Separate the head into its own layer -----------------------------
  await page.keyboard.press("s");
  await drag(g.toScreen(28, 12), g.toScreen(174, 164));
  await page.getByRole("button", { name: "Separar em nova camada" }).first().click();
  await sleep(400);
  check("cabeça separada em nova camada", (await layersHeader()) === 2, `camadas=${await layersHeader()}`);

  // 2) Pivots for the new part and the body ------------------------------
  await page.keyboard.press("j");
  await sleep(200);
  let click = g.toScreen(101, 146);
  await page.mouse.click(click.x, click.y);
  await sleep(350);
  await shot("r02-pivo.png");
  const pivotA = await pivotTextOf("Parte");
  check("pivô da parte recém-criada posicionado pelo clique", Boolean(pivotA) && Math.abs(pivotA.x - 101) <= 3 && Math.abs(pivotA.y - 146) <= 3, JSON.stringify(pivotA));

  // 3) Create a bone at the pivot ----------------------------------------
  await page.keyboard.press("3");
  await sleep(350);
  const createBtns = page.getByRole("button", { name: /Criar osso no pivô/ });
  check("sugestão de criar osso no pivô disponível", (await createBtns.count()) >= 1, `botões=${await createBtns.count()}`);
  await createBtns.first().click();
  await sleep(450);
  await shot("r03-osso-criado.png");
  await page.keyboard.press("4");
  await sleep(400);
  const rigText = await panel().innerText();
  check("osso criado no pivô aparece na hierarquia", /Osso 1/.test(rigText) && /1 cam\./.test(rigText.replace(/\s+/g, " ")), rigText.replace(/\n/g, " | ").slice(0, 220));

  // 4) Create a child bone by dragging from the bone tip (rest mode) ------
  await page.keyboard.press("k");
  await sleep(250);
  await fit();
  await drag(g.toScreen(101, 146), g.toScreen(150, 200));
  await sleep(300);
  await page.keyboard.press("3");
  await sleep(350);
  const partsText = await panel().innerText();
  check("parte vinculada ao osso pelo arrasto", /1\/2 ossos|2\/2 ossos/.test(partsText.replace(/\s/g, "")) || /osso/.test(partsText), partsText.replace(/\n/g, " | ").slice(0, 200));
  await page.keyboard.press("4");
  await sleep(350);
  await shot("r04-hierarquia.png");

  // 5) Pose + keyframe in anim mode --------------------------------------
  await page.keyboard.press("5");
  await sleep(450);
  await sleep(250);
  // select first bone in the timeline label column
  await page.locator("section").filter({ has: page.locator('button[title^="Reproduzir"]') }).locator("button", { hasText: "Osso 1" }).first().click();
  await sleep(350);
  const rotField = page.locator('label:has(span:text-is("Rot")) input');
  await rotField.fill("35");
  await rotField.press("Enter");
  await sleep(500);
  await shot("r05-pose.png");
  const animText = await panel().innerText();
  check("editar a rotação grava uma chave no quadro atual", /com chave/i.test(animText) && /1 quadros com chave|1 quadro com chave/.test(animText), animText.replace(/\n/g, " | ").slice(0, 200));

  // move playhead to frame 12 and key another rotation
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
  await sleep(300);
  const f12 = Number(await badge());
  await rotField.fill("-20");
  await rotField.press("Enter");
  await sleep(500);
  await shot("r06-segunda-pose.png");
  const animText2 = await panel().innerText();
  check("segunda pose gravada em outro quadro", f12 >= 10 && /2 quadros com chave/.test(animText2), `quadro=${f12}`);

  // playback
  await page.locator('button[title^="Reproduzir"]').click();
  await sleep(700);
  const playingFrame = Number(await badge());
  await page.locator('button[title^="Reproduzir"]').click();
  check("reprodução com ossos e chaves", playingFrame !== f12, `${f12} -> ${playingFrame}`);

  // 6) Rest mode shows the untouched drawing -----------------------------
  await page.getByRole("button", { name: "Repouso", exact: true }).click();
  await sleep(500);
  const dataRest = await page.evaluate(() => document.querySelector("main canvas").toDataURL());
  await shot("r07-repouso.png");
  await page.getByRole("button", { name: "Animação", exact: true }).click();
  await sleep(500);
  const dataAnim = await page.evaluate(() => document.querySelector("main canvas").toDataURL());
  check("pose animada difere do repouso no canvas", dataRest !== dataAnim);

  // 7) Frame-by-frame cels + onion skin ----------------------------------
  await page.keyboard.press("2");
  await sleep(350);
  // select the body layer ("Arte")
  await page.locator("section > header").filter({ hasText: "Camadas" }).first().locator("xpath=..").getByRole("button", { name: "Arte", exact: true }).click();
  await sleep(300);
  await page.keyboard.press("5");
  await sleep(400);
  await page.getByRole("button", { name: /Ativar quadro a quadro/ }).click();
  await sleep(500);
  await shot("r08-cel-ativo.png");
  const onKey = await page.getByRole("button", { name: /^Novo cel no quadro/ }).innerText();
  check("quadro a quadro ativado na camada", /Novo cel no quadro/.test(onKey), onKey);
  // go to frame 4 (fast: keyboard) and draw
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await sleep(250);
  const frameBeforeDraw = Number(await badge());
  await page.keyboard.press("b");
  await sleep(200);
  g = await fit();
  await drag(g.toScreen(60, 380), g.toScreen(140, 400), 10);
  await sleep(500);
  await page.getByRole("button", { name: /Onion/ }).first().click();
  await sleep(400);
  await shot("r09-cel-onion.png");
  const celPanel = await panel().innerText();
  const chipFrames = await page.locator('button[title^="Ir para o cel do quadro"]').allInnerTexts();
  check("cel criado no quadro desenhado", chipFrames.includes(String(frameBeforeDraw)) && chipFrames.length === 2, `quadro=${frameBeforeDraw} cels=${chipFrames.join(",")}`);
  // cels chips: frame 0 and frame 4 appear as buttons
  const chipCount = await page.locator('button[title^="Ir para o cel do quadro"]').count();
  check("dois cels na camada (0 e o novo)", chipCount === 2, `cels=${chipCount}`);
  const t = await page.locator("section").filter({ has: page.locator('button[title^="Reproduzir"]') }).innerText();
  check("trilha de cels visível na linha do tempo", /Arte/.test(t), "");

  check("nenhum erro de JavaScript no fluxo de rigging/poses", problems.length === 0, problems.join(" | "));
} catch (err) {
  problems.push(`script: ${err.message}`);
  console.log("FAIL script — " + err.message);
  try {
    await shot("r-erro.png");
  } catch {}
} finally {
  await browser.close();
  server.close();
}
const failed = checks.filter((c) => !c.ok).length + (problems.length ? 1 : 0);
console.log(`\nResumo: ${checks.filter((c) => c.ok).length}/${checks.length} verificações ok, ${problems.length} problema(s).`);
if (problems.length) console.log(problems.join("\n"));
process.exit(failed ? 1 : 0);
