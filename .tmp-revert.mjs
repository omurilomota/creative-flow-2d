import fs from "node:fs";

function edit(p, jobs) {
  let s = fs.readFileSync(p, "utf8");
  for (const job of jobs) {
    const c = s.split(job.old).length - 1;
    if (c !== 1) throw new Error(`${p}: anchor matched ${c}x (expected 1): ${job.old.slice(0, 60)}`);
    s = s.split(job.old).join(job.neu);
  }
  fs.writeFileSync(p, s);
  console.log("reverted", p);
}

// store.ts
const storeJobs = [
  {
    old: '  dismissedHints: string[];\n  /** Tutorial guiado "Artista Supremo": 0 = não iniciado, 1-6 = passo ativo, 7 = concluído/pulado. */\n  tutorialStep: number;\n  tutorialEnabled: boolean;\n  tutorialCompleted: boolean;\n  past: Snapshot[];',
    neu: "  dismissedHints: string[];\n  past: Snapshot[];",
  },
  {
    old: "    dismissedHints: [],\n    tutorialStep: 0,\n    tutorialEnabled: false,\n    tutorialCompleted: false,\n    past: [],",
    neu: "    dismissedHints: [],\n    past: [],",
  },
  {
    old: "  const st = baseState();\n  initTutorial(st);\n  try {",
    neu: "  const st = baseState();\n  try {",
  },
];

// tutorial section: drop everything from the tutorial marker to (but excluding) the view marker
{
  const p = "src/store/store.ts";
  let s = fs.readFileSync(p, "utf8");
  const startAnchor = "/* ------------------------------------------------ tutorial (Artista Supremo) */";
  const viewMarker = "/* ---------------------------------------------------------------- view */";
  const i = s.indexOf(startAnchor);
  if (i === -1) throw new Error("tutorial marker not found");
  const j = s.indexOf(viewMarker, i);
  if (j === -1) throw new Error("view marker not found");
  s = s.slice(0, i) + viewMarker + s.slice(j + viewMarker.length);
  fs.writeFileSync(p, s);
  console.log("reverted tutorial block in", p);
}
edit("src/store/store.ts", storeJobs);

// App.tsx
edit("src/App.tsx", [
  {
    old: 'import { ArtistaSupremo } from "./ui/ArtistaSupremo";\n',
    neu: "",
  },
  {
    old: "  redo,\n  saveProject,\n  useApp,\n  setDialog,",
    neu: "  redo,\n  saveProject,\n  setDialog,",
  },
  {
    old: "export default function App() {\n  const app = useApp();\n  useEffect(() => {",
    neu: "export default function App() {\n  useEffect(() => {",
  },
  {
    old: "          {app.tutorialEnabled ? <ArtistaSupremo /> : null}\n",
    neu: "",
  },
]);

// Header.tsx
edit("src/ui/Header.tsx", [
  {
    old: 'import { ChevronDown, ExternalLink, GraduationCap, Image, Redo2, Undo2 } from "lucide-react";',
    neu: 'import { ChevronDown, ExternalLink, Image, Redo2, Undo2 } from "lucide-react";',
  },
  {
    old: "  saveProject,\n  startTutorial,\n  setDialog,",
    neu: "  saveProject,\n  setDialog,",
  },
  {
    old: '        <Btn\n          variant="ghost"\n          onClick={() => startTutorial()}\n          title="Reabrir tutorial do Artista Supremo"\n        >\n          <GraduationCap size={13} />\n          Reabrir tutorial\n        </Btn>\n',
    neu: "",
  },
]);

// move newly created files out of the tree temporarily
fs.renameSync("src/ui/ArtistaSupremo.tsx", ".tmp-bak/ArtistaSupremo.tsx.tmp");
fs.renameSync("src/ui/ArtistaSupremoTutorial.tsx", ".tmp-bak/ArtistaSupremoTutorial.tsx.tmp");
console.log("reverted");
