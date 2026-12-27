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
import { actionForToken, shortcutTokenFromEvent, type ShortcutAction } from "./model/shortcuts";

/** Ações de atalho que apenas trocam a ferramenta ativa. */
const TOOL_ACTIONS: ShortcutAction[] = [
  "select",
  "brush",
  "pencil",
  "eraser",
  "circle",
  "rect",
  "line",
  "floodFill",
  "colorPicker",
  "magicWand",
  "bone",
  "pivot",
  "pan",
  "moveLayer",
  "rotateLayer",
];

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
      if (["1", "2", "3", "4", "5", "6"].includes(e.key)) {
        setStep(STEP_ORDER[Number(e.key) - 1]);
        return;
      }

      // Atalhos configuráveis: o mapa do store é a única fonte da verdade.
      const token = shortcutTokenFromEvent(e);
      if (!token) return;
      // Alias fixo herdado da versão anterior (Ctrl+Y também refaz).
      if (token === "ctrl+y") {
        e.preventDefault();
        redo();
        return;
      }
      const action = actionForToken(getState().shortcuts, token);
      if (!action) return;
      if (TOOL_ACTIONS.includes(action)) {
        setTool(action as ToolId);
        return;
      }
      switch (action) {
        case "fitView":
          fitView();
          break;
        case "playPause":
          e.preventDefault();
          togglePlay();
          break;
        case "save":
          e.preventDefault();
          void saveProject();
          break;
        case "saveAs":
          e.preventDefault();
          setDialog("saveAs");
          break;
        case "undo":
          e.preventDefault();
          undo();
          break;
        case "redo":
          e.preventDefault();
          redo();
          break;
      }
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
