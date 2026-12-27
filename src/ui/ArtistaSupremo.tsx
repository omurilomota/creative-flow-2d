import { ArrowRight, EyeOff, SkipForward } from "lucide-react";
import { cn } from "../utils/cn";
import { useApp, nextTutorialStep, skipTutorial, disableTutorial } from "../store/store";
import { TUTORIAL_STEPS, tutorialStepDef } from "./ArtistaSupremoTutorial";
import { Btn } from "./kit";

/** Avatar SVG do Artista Supremo — artista com boné, bigode e pincel. */
function ArtistAvatar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" className={className}>
      {/* corpo (camisa escura) */}
      <path
        d="M18,96 C20,74 34,66 48,66 C62,66 76,74 78,96 Z"
        fill="#1c1c1c"
        stroke="#050505"
        strokeWidth="2"
      />
      {/* gola amarela */}
      <path d="M40,66 L48,77 L56,66 Z" fill="#eab308" stroke="#050505" strokeWidth="1.5" />
      {/* pescoço */}
      <rect x="43" y="56" width="10" height="10" fill="#e8b08a" stroke="#050505" strokeWidth="1.5" />
      {/* orelhas */}
      <circle cx="31" cy="41.5" r="3.5" fill="#e8b08a" stroke="#050505" strokeWidth="1.5" />
      <circle cx="65" cy="41.5" r="3.5" fill="#e8b08a" stroke="#050505" strokeWidth="1.5" />
      {/* cabeça */}
      <circle cx="48" cy="41" r="17" fill="#e8b08a" stroke="#050505" strokeWidth="2" />
      {/* boné */}
      <path d="M31,33 A17,17 0 0 1 65,33 Z" fill="#eab308" stroke="#050505" strokeWidth="2" />
      <circle cx="48" cy="14" r="4" fill="#f97316" stroke="#050505" strokeWidth="1.5" />
      {/* sobrancelhas */}
      <rect x="37" y="38.2" width="8" height="2.2" rx="1.1" fill="#050505" />
      <rect x="51" y="38.2" width="8" height="2.2" rx="1.1" fill="#050505" />
      {/* olhos */}
      <circle cx="41" cy="44" r="2.2" fill="#050505" />
      <circle cx="55" cy="44" r="2.2" fill="#050505" />
      {/* nariz */}
      <circle cx="48" cy="49" r="2" fill="#d48f63" stroke="#050505" strokeWidth="1" />
      {/* bigode */}
      <path
        d="M48,51.5 C45,47.5 35,47.5 32,53 C34,57.5 45,57.5 48,54.5 C51,57.5 62,57.5 64,53 C61,47.5 51,47.5 48,51.5 Z"
        fill="#1c1c1c"
        stroke="#050505"
        strokeWidth="1"
      />
      {/* aba do boné */}
      <rect x="27" y="30" width="42" height="8" rx="2.5" fill="#f97316" stroke="#050505" strokeWidth="2" />
      {/* pincel (diagonal à direita) */}
      <g transform="rotate(24 74 74)">
        <rect x="70.5" y="66" width="7" height="22" rx="2.5" fill="#262626" stroke="#050505" strokeWidth="2" />
        <path d="M70,66 L78,66 L76,53 L72,53 Z" fill="#eab308" stroke="#050505" strokeWidth="2" />
      </g>
      {/* mão */}
      <circle cx="73.5" cy="89" r="6.5" fill="#e8b08a" stroke="#050505" strokeWidth="2" />
    </svg>
  );
}

/**
 * Tutorial guiado "Artista Supremo": avatar + balão de fala com a dica do passo atual.
 * Só renderiza quando o tutorial está habilitado (e há um passo ativo).
 */
export function ArtistaSupremo() {
  const app = useApp();
  if (!app.tutorialEnabled || app.tutorialStep < 1 || app.tutorialStep > 6) return null;
  const def = tutorialStepDef(app.tutorialStep);
  const progress = Math.min(app.tutorialStep, TUTORIAL_STEPS.length);

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-30 w-[330px] max-w-[calc(100%-1.5rem)]" aria-label="Tutorial do Artista Supremo">
      <div className="border-2 border-edge bg-panel2 shadow-industrial">
        {/* cabeçalho: avatar + identidade */}
        <div className="flex items-center gap-2 border-b-2 border-edge bg-panel px-2.5 py-2">
          <div className="grid h-14 w-14 shrink-0 place-items-center border-2 border-edge bg-panel2">
            <ArtistAvatar className="h-12 w-12" />
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[12px] font-mono font-bold uppercase tracking-tight text-ink">
              Artista Supremo
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="border border-accent bg-[#0d0a00] px-1 py-px text-[10px] font-mono uppercase text-accent">
                {def.title}
              </span>
              <span className="text-[10px] font-mono uppercase text-dim">
                Passo {app.tutorialStep} de {TUTORIAL_STEPS.length}
              </span>
            </div>
          </div>
        </div>

        {/* balão de fala */}
        <div className="px-3 py-2.5" aria-live="polite">
          <p className="text-[12px] font-mono leading-relaxed text-muted">{def.body}</p>

          {/* progresso */}
          <div className="mt-2 flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {TUTORIAL_STEPS.map((s) => (
                <span
                  key={s.step}
                  className={cn(
                    "h-1.5 flex-1 rounded-none border border-edge",
                    s.step <= progress ? "bg-accent" : "bg-panel",
                  )}
                />
              ))}
            </div>
            <span className="shrink-0 text-[10px] font-mono tabular-nums text-dim">
              {app.tutorialStep}/{TUTORIAL_STEPS.length}
            </span>
          </div>
        </div>

        {/* ações */}
        <div className="flex flex-col gap-1.5 border-t-2 border-edge bg-panel px-2.5 py-2">
          <Btn
            variant="solid"
            onClick={() => nextTutorialStep()}
            className="w-full"
            title={app.tutorialStep >= TUTORIAL_STEPS.length ? "Concluir o tutorial" : "Avançar para o próximo passo"}
          >
            Próximo
            <ArrowRight size={12} />
          </Btn>
          <div className="flex gap-1.5">
            <Btn
              variant="ghost"
              onClick={() => skipTutorial()}
              className="flex-1 justify-center"
              title="Pular o tutorial"
            >
              <SkipForward size={12} />
              Pular tutorial
            </Btn>
            <Btn
              variant="ghost"
              onClick={() => disableTutorial()}
              className="flex-1 justify-center"
              title="Desativar as dicas do Artista Supremo"
            >
              <EyeOff size={12} />
              Desativar dicas
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
