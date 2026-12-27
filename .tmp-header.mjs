import fs from "node:fs";
const p = process.argv[2];
let s = fs.readFileSync(p, "utf8");
const edits = [
  {
    old: 'import { ChevronDown, ExternalLink, Image, Redo2, Undo2 } from "lucide-react";',
    neu: 'import { ChevronDown, ExternalLink, GraduationCap, Image, Redo2, Undo2 } from "lucide-react";',
  },
  {
    old: "  openProjectFile,\n  redo,\n  saveProject,",
    neu: "  openProjectFile,\n  redo,\n  saveProject,\n  startTutorial,",
  },
  {
    old: '        <Btn variant="outline" onClick={() => setDialog("help")} title="Guia rápido, atalhos e limitações do MVP">\n          Ajuda\n        </Btn>',
    neu: '        <Btn\n          variant="ghost"\n          onClick={() => startTutorial()}\n          title="Reabrir tutorial do Artista Supremo"\n        >\n          <GraduationCap size={13} />\n          Reabrir tutorial\n        </Btn>\n        <Btn variant="outline" onClick={() => setDialog("help")} title="Guia rápido, atalhos e limitações do MVP">\n          Ajuda\n        </Btn>',
  },
];
for (const e of edits) {
  const c = s.split(e.old).length - 1;
  if (c !== 1) throw new Error(`anchor matched ${c}x: ${e.old.slice(0, 60)}`);
  s = s.split(e.old).join(e.neu);
}
fs.writeFileSync(p, s);
console.log("ok");
