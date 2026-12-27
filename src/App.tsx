import { useEffect } from "react";
import { CanvasView } from "./ui/CanvasView";
import { FlowRail } from "./ui/FlowRail";
import { Header } from "./ui/Header";
import { Toolbar } from "./ui/Toolbar";
import { ArtistaSupremo } from "./ui/ArtistaSupremo";
import { RightPanel } from "./ui/StepPanels";
import { Timeline } from "./ui/Timeline";
import { Dialogs } from "./ui/Dialogs";
import {
  fitView,
  firstFrame,
  getState,
  lastFrame,
  nextFrame,
  prevFrame,
  redo,
  saveProject,
  useApp,
  setDialog,
  setStep,
  setTool,
  toast,
  togglePlay,
  undo,
} from "./store/store";
import { STEP_ORDER, type ToolId } from "./model/flow";

const TOOL_KEYS: Record<string, ToolId> = {
  b: "brush",
  l: "pencil",
  e: "eraser",
  s: "select",
  c: "circle",
  r: "rect",
  g: "floodFill",
  i: "colorPicker",
  m: "magicWand",
  k: "bone",
  j: "pivot",
  h: "pan",
};

export default function App() {
  const app = useApp();
  useEffect(() => {
    if (getState().doc.name.startsWith("Mascote")) {
      toast("Exemplo aberto: pressione Reproduzir na linha do tempo. Use “Novo” ou “Exemplos” para trocar.");
    }

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (e.key === "Escape") {
        if (!typing) setDialog(null);
        return;
      }
      if (typing) return;
      if (getState().dialog) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl && k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (ctrl && k === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (ctrl && k === "s") {
        e.preventDefault();
        void saveProject();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevFrame();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        nextFrame();
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        firstFrame();
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        lastFrame();
        return;
      }
      if (k === "f") {
        fitView();
        return;
      }
      if (["1", "2", "3", "4", "5", "6"].includes(e.key)) {
        setStep(STEP_ORDER[Number(e.key) - 1]);
        return;
      }
      const tool = TOOL_KEYS[k];
      if (tool) setTool(tool);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-screen min-h-0 flex-col overflow-hidden bg-bg text-ink select-none">
      <Header />
      <FlowRail />
      <div className="flex min-h-0 flex-1">
        <Toolbar />
        <main className="relative min-w-0 flex-1 bg-bg">
          <CanvasView />
          {app.tutorialEnabled ? <ArtistaSupremo /> : null}
        </main>
        <RightPanel />
      </div>
      <Timeline />
      <Dialogs />
    </div>
  );
}
