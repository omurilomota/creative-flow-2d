import fs from "node:fs";
const p = process.argv[2];
let s = fs.readFileSync(p, "utf8");
const edits = [
  {
    old: 'import { Toolbar } from "./ui/Toolbar";',
    neu: 'import { Toolbar } from "./ui/Toolbar";\nimport { ArtistaSupremo } from "./ui/ArtistaSupremo";',
  },
  {
    old: "  redo,\n  saveProject,",
    neu: "  redo,\n  saveProject,\n  useApp,",
  },
  {
    old: "export default function App() {\n  useEffect(() => {",
    neu: "export default function App() {\n  const app = useApp();\n  useEffect(() => {",
  },
  {
    old: "          <CanvasView />\n        </main>",
    neu: "          <CanvasView />\n          {app.tutorialEnabled ? <ArtistaSupremo /> : null}\n        </main>",
  },
];
for (const e of edits) {
  const c = s.split(e.old).length - 1;
  if (c !== 1) throw new Error(`anchor matched ${c}x: ${e.old.slice(0, 60)}`);
  s = s.split(e.old).join(e.neu);
}
fs.writeFileSync(p, s);
console.log("ok");
