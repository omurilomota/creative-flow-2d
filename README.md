# Creative Flow 2D — MVP

Um **ambiente único de criação 2D**: desenhar, organizar camadas/partes, criar o esqueleto,
animar (por ossos e quadro a quadro), visualizar e exportar — sem sair do mesmo documento e sem
trocar de aplicativo.

> Hipótese testada: o artista consegue produzir um personagem animado e exportá-lo para um
> pipeline 2D (ex.: Godot) em um fluxo contínuo, com o canvas sempre como área principal e as
> etapas apenas como orientação — nunca como obrigação.

---

## 1. Como executar

Requisitos: Node 20+ (testado com Node 20.20) e um navegador moderno com Canvas 2D.
Funciona em Linux, macOS e Windows; no Linux também roda sem interface gráfica para os testes
(Playwright + Chromium).

```bash
npm install          # instala dependências
npm run dev          # servidor de desenvolvimento (Vite) -> http://localhost:5173
npm run build        # build de produção (arquivo único em dist/index.html)
npm run preview      # serve o build de produção
```

O aplicativo é 100% local: não há backend, contas, nuvem ou telemetria. Projetos são salvos e
abertos como arquivos no computador.

### Testes

```bash
npm run build        # build de produção (gera dist/index.html, usado pelo E2E)
npm test             # 45 testes unitários (Vitest, ambiente Node) — modelo, transformações,
                     # interpolação, plano de renderização, serialização, exportação, ZIP, fluxo
npm run test:e2e     # 44 verificações ponta a ponta no build real (Playwright + Chromium);
                     # execute o build antes; na primeira vez: npx playwright install chromium
```

Os testes E2E sobem o `dist/index.html` em um servidor local, abrem no Chromium e executam o
fluxo real: desenhar, desfazer/refazer, reproduzir, salvar, reabrir, importar PNG, exportar
spritesheet/PNG/sequência, separar partes, definir pivô, criar ossos, gravar poses, criar cels e
ligar o onion skin. Resultados da última execução estão na seção 7.

---

## 2. Stack, arquitetura e decisões

| Camada | Tecnologia | Licença |
| --- | --- | --- |
| UI | React 19 + TypeScript 5.9 | MIT |
| Build/dev | Vite 7 (`vite-plugin-singlefile`) | MIT |
| Estilo | Tailwind CSS v4 (tema customizado, sem kit de UI) | MIT |
| Ícones | `lucide-react` (ISC) | ISC |
| Render | Canvas 2D nativo (sem bibliotecas de render) | — |
| Testes | Vitest 4 (MIT) + Playwright (Apache-2.0) | — |

Decisões:

- **Por que web/TypeScript?** O repositório já era um projeto React+Vite+Tailwind vazio. Manter
  a stack evita reescrever infraestrutura, roda em qualquer desktop (incluindo Linux) sem
  toolchain nativa, tem Canvas 2D maduro para raster e permite testar o render de verdade em um
  navegador headless. O desempenho é suficiente para o escopo do MVP.
- **Núcleo puro e testável**: todo o modelo do documento, matemática de transformação,
  interpolação, plano de renderização, layout de exportação e ZIP vivem em `src/model/*` sem
  nenhuma dependência de DOM. A UI e o render consomem esse núcleo.
- **Nenhum asset de terceiros**: o personagem de demonstração ("mascote") é gerado por código
  (`src/render/demoPaint.ts`), assim como os ícones da interface.
- **Sem abstrações antecipadas**: não há plugin system, store genérica, undo por comando
  granular, ECS, vetores ou malhas. O que existe é usado de ponta a ponta.

```
src/
  model/        núcleo puro (sem DOM)
    types.ts        Doc, Layer, Bone, Key, Pose, Track, AnimSettings...
    transform.ts    matrizes afins, hierarquia de ossos, poses, deltas, amostragem de chaves
    document.ts     operações: camadas, pivôs, ossos (criar/remover/reparentar), chaves, cels
    renderPlan.ts   "o que desenhar em cada quadro": ops + matrizes + onion skin
    exportPlan.ts   layout de spritesheet, CRC32, escritor ZIP (store-only)
    serialize.ts    (de)serialização e normalização defensiva de projetos
    flow.ts         etapas, status de conclusão e sugestões contextuais
    demo.ts         documento de exemplo (mascote articulado + variante em partes)
  render/       DOM/Canvas
    raster.ts       canvas helpers, bounds alfa, load/save de imagem, download
    render.ts       compositor do plano, export de quadro/spritesheet, cena interativa
    demoPaint.ts    desenho procedural do mascote (original)
  store/
    store.ts        estado (useSyncExternalStore), histórico por snapshots, ações
    interaction.ts  gestos de ponteiro: traço, seleção, ossos, pivô
  ui/           React
    Header, FlowRail, Toolbar, CanvasView, LayersPanel, StepPanels, Timeline, Dialogs, kit
scripts/
  smoke.mjs       E2E: carregar, desenhar, undo/redo, salvar/abrir, exportar, partes, novo doc
  smoke-rig.mjs   E2E: separar parte -> pivô -> osso -> poses -> playback -> cels -> onion
```

### Modelo do documento (resumo)

```jsonc
{
  "version": 1,
  "name": "Mascote — exemplo animado",
  "width": 640, "height": 640,
  "layers": [ // ordem de pintura: base -> topo
    { "id": "l_…", "name": "Braço direito", "visible": true, "locked": false,
      "isPart": true, "boneId": "b_…", "pivot": { "x": 364, "y": 198 },
      "image": "img_…",                 // raster de repouso (id -> PNG no arquivo do projeto)
      "cels": { "0": "cel_…", "4": "cel_…" } } // quadro a quadro (segura até o próximo cel)
  ],
  "bones": [  // hierarquia pai/filho; origem e rotação no espaço local do pai
    { "id": "b_…", "name": "Braço direito", "parentId": "b_corpo",
      "x": 62.3, "y": -8.1, "rotation": 1.63, "length": 98.4 }
  ],
  "anim": {
    "fps": 12, "duration": 24, "loop": true,
    "tracks": [ { "boneId": "b_…", "keys": [ { "frame": 0, "dx": 0, "dy": 0,
                   "rotation": 0, "scaleX": 1, "scaleY": 1 } ] } ],
    "clips": [ { "name": "Idle", "startFrame": 0, "endFrame": 11, "loop": true } ] // ações nomeadas
  }
}
```

O arquivo de projeto (`*.cflow.json`) é esse documento + um mapa `rasters[id] = {x, y, w, h, png}`
com cada raster recortado pelo seu retângulo de pixels não transparentes e embutido em base64.

**Como a animação funciona** — cada osso tem uma pose de repouso (transformação rígida). A pose
animada de um osso é `W_pose = W_pose(pai) · T(origem + Δxy) · R(ângulo de repouso + Δrot) ·
S(escala)`. A camada vinculada recebe `D = W_pose · W_repouso⁻¹` aplicada sobre a arte original,
o que mantém os pixels de repouso intactos. Sem chave, a pose é `W_pose · W_rest⁻¹ = I`
(repouso exato). Isso também garante que o modo **Repouso** (edição da arte) mostra sempre a arte
1:1 e que o modo **Animação** mostra a pose do quadro atual.

---

## 3. Como realizar o teste principal (roteiro)

O aplicativo abre com o **exemplo "Mascote — exemplo animado"** já carregado (6 camadas/partes,
6 ossos, 5 poses, 12 fps, 24 quadros). Pressione **Reproduzir** (ou `Espaço`) e veja o mascote
acenar. Para percorrer o fluxo completo desde o início:

1. **Abrir/criar** — `Exemplos ▾ → Partes para montar` abre o mascote desmontado em uma única
   camada (para praticar a preparação), ou `Novo` cria um documento com dimensões configuráveis
   (16–2048 px). `Abrir` reabre um `*.cflow.json`.
2. **Desenhar/importar** (etapa **Arte**, tecla `1`): escolha Pincel (`B`), Lápis pixel-perfect
   (`L`), Borracha (`E`); o fundo é transparente com grade quadriculada, roda do mouse = zoom no
   cursor, `H` ou botão do meio = mover a tela, `F` = ajustar à tela. `Importar PNG como camada`
   adiciona uma imagem como nova camada centralizada.
3. **Organizar** (etapa **Camadas**, tecla `2`): no painel Camadas, `+` cria camada; olho
   exibe/oculta; cadeado bloqueia; duplo clique renomeia; setas reordenam; lixeira exclui
   (`Ctrl+Z` desfaz). Para separar uma parte: ferramenta **Seleção** (`S`), arraste um retângulo
   ao redor da parte e clique em **Separar em nova camada** — a parte é recortada para uma nova
   camada marcada como "parte", com pivô provisório no centro; a arte original é preservada
   (`Ctrl+Z` desfaz). Nomeie a camada com os atalhos de nome (Cabeça, Tronco, Braço esquerdo…).
4. **Definir pivôs** (etapa **Partes**, tecla `3`): marque as camadas como partes (`Puzzle`) e
   use **Definir pivô no ombro/quadril/…**, que seleciona a camada e ativa a ferramenta **Pivô**
   (`J`); clique no ponto de articulação. Arraste o pivô para ajustar. O botão **Criar osso no
   pivô** cria o osso com origem no pivô e já vincula a parte.
5. **Esqueleto** (etapa **Esqueleto**, tecla `4`, no modo **Repouso**): com **Osso** (`K`),
   arraste de um ponto de articulação até a ponta. Comece o arrasto na ponta/origem de um osso
   existente para criar um **filho** (hierarquia); arraste o corpo para girar; o círculo na
   origem move a origem. No painel, edite nome, **pai** (com a posição de repouso preservada),
   comprimento e ângulo, ou remova o osso (filhos são reconectados ao pai). Partes sem osso
   aparecem em "Vínculos das partes" com alerta e ações para criar/vincular.
6. **Animar** (etapa **Animação**, tecla `5` — entra no modo Animação e abre a linha do tempo):
   - Selecione um osso na tela, no painel ou na trilha; **arraste** o corpo para girar ou o
     círculo de origem para mover: cada edição grava uma **chave** no quadro atual
     (X, Y, rotação, escala nos eixos do osso — também editáveis numericamente).
   - Mova o playhead (clique na régua, `←`/`→`, `Home`/`End`), crie novas poses. `Espaço`
     reproduz/pausa; `Loop` e `FPS`/`Duração` ficam em "Configuração da animação".
   - **Copiar pose** captura todos os ossos com chave no quadro; **Colar no quadro** grava essa
     pose no quadro atual (duplicação de poses / criar esperas).
   - **Quadro a quadro**: selecione uma camada e clique em **Ativar quadro a quadro**. O desenho
     base vira o primeiro cel; desenhe nos outros quadros (o cel é criado como cópia do anterior
     e as edições afetam apenas aquele quadro). **Onion** mostra o quadro anterior a 30%.
7. **Corrigir o desenho sem sair do projeto**: clique em **Repouso**, volte à etapa Arte e
   desenhe/importe. Pivôs, ossos, chaves e cels continuam intactos e o modo Animação continua
   reproduzindo as poses.
8. **Exportar** (etapa **Exportar**, tecla `6`): escolha Spritesheet, PNG do quadro atual ou
   Sequência `.zip`; ajuste escala (0,5×/1×/2×), colunas (ou Auto) e espaçamento (px). A
   **visualização** aparece antes de exportar, com as dimensões finais. A spritesheet baixa o
   PNG e um JSON com grade, fps e o retângulo de cada quadro:

   ```jsonc
   {
     "format": "creativeflow2d-spritesheet", "image": "mascote_sheet.png",
     "sheet": { "width": 3232, "height": 3232, "columns": 5, "rows": 5, "padding": 8 },
     "frame": { "width": 640, "height": 640 },
     "animation": { "fps": 12, "frames": 24, "loop": true },
     "frames": [ { "index": 0, "x": 0, "y": 0, "w": 640, "h": 640 } ]
   }
   ```

   Para **Godot**: importe o PNG como textura e monte o `SpriteFrames`/`AnimatedSprite2D` com a
   grade e os retângulos do JSON (ou use "Grade" com 5×5 e offset 8 px). Todas as exportações
   usam a animação completa, o tamanho do documento e fundo transparente.
9. **Salvar/reabrir**: `Salvar` (`Ctrl+S`) baixa o `*.cflow.json`; `Abrir` reabre com camadas,
   rasters, pivôs, esqueleto, hierarquia, chaves, cels e configuração de animação.

---

## 4. Funcionalidades efetivamente implementadas

**Canvas e desenho**
- Documento com dimensões configuráveis (16–2048 px; redimensionável depois via "Aplicar", com
  aviso de corte nas bordas).
- Zoom (roda do mouse no cursor, botões, 100%), pan (ferramenta Mover, botão do meio, `F`).
- Fundo transparente com grade quadriculada; arte fora do documento recortada pelo artboard.
- Pincel (traço suave com pontas arredondadas, tamanho 1–80 px, cor), Lápis
  pixel-perfect (1–8 px, sem antialias, preenchimento por linhas Bresenham), Borracha
  (2–120 px, apaga para transparência), paleta + seletor de cor.
- Seleção retangular (mostrada com contorno tracejado; separa, apaga pixels ou cancela).
- Desfazer/refazer (60 níveis, por snapshot do documento + rasters com copy-on-write).

**Camadas e preparação**
- Painel de camadas: criar, excluir, renomear (duplo clique), reordenar, ocultar/exibir,
  bloquear/desbloquear, importar PNG como camada.
- Separar seleção em nova camada, marcada como parte, com pivô provisório (não destrutivo).
- Marcar/desmarcar camada como parte, com atalhos de nome (Cabeça, Tronco, Braços, Pernas).
- Ajustar pivô por clique/arraste (a camada é marcada como parte ao definir o pivô).

**Sistema de ossos**
- Criar ossos arrastando (raiz ou filho quando o arrasto começa na ponta/origem de outro osso).
- Hierarquia pai/filho com lista indentada, re-parentalização que preserva a posição de repouso
  (rejeita ciclos), criação de filho a partir de um osso selecionado, remoção com reconexão dos
  filhos ao avô.
- Edição de origem (arrastar o círculo), rotação (arrastar o corpo), comprimento e ângulo
  (numérico), nome.
- Associar camadas a ossos (seletor na camada, "Criar osso no pivô", "Reancorar osso",
  "Vincular a osso existente").
- Transformações rígidas das partes; um osso por camada; várias camadas podem seguir o mesmo osso.

**Timeline e animação**
- FPS (1–60), duração em quadros (1–240), loop, reprodução/pausa com `requestAnimationFrame`
  (acumulador de tempo, respeita o fps), navegação por quadros (botões, setas, Home/End, clique
  na régua).
- Chaves de posição (X, Y), rotação e escala (nos eixos do osso) por osso; interpolação linear
  entre chaves, com espera antes da primeira e depois da última.
- Gravação de pose ao arrastar ossos no modo Animação, painel numérico e "Gravar pose";
  remoção de chave por quadro; duplo clique na trilha cria uma chave de espera.
- Duplicação de poses: copiar a pose de um quadro e colar em outro (todos os ossos com chave).
- Quadro a quadro por camada (cels com semântica de espera até o próximo cel), onion skin do
  quadro anterior a 30%, indicador de cels na linha do tempo, criação/remoção de cels.
- Ossos e cels convivem no mesmo documento e na mesma reprodução (um cel de camada vinculada a
  osso também segue o osso).
- **Clipes de ação**: fatias nomeadas da linha do tempo (`anim.clips`), com criação no quadro
  atual, remoção, navegação (clipe anterior/próximo) e destaque colorido na régua. O exemplo
  "Lutador de jogo de luta" traz 72 quadros a 12 fps em 8 clipes (Idle, Andar, socos, chutes,
  Desviar e Golpe corpo a corpo), cada um começando e terminando na pose neutra.

**UX**
- Canvas como área principal; barra de ferramentas fixa e discreta; ferramentas padrão mudam
  conforme a etapa; opções da ferramenta ativa em uma barra flutuante no topo.
- Etapas 1–6 na barra de fluxo, com status de conclusão (ponto/check) e navegação livre (clique
  ou teclas `1`–`6`). Nada bloqueia; todas as ferramentas estão sempre disponíveis.
- Alternância explícita **Repouso / Animação** (evita ambiguidade entre editar arte e posar).
- Sugestões contextuais derivadas do estado do documento (nunca por temporizador), dispensáveis
  individualmente, com ações diretas: ex. "Seu personagem está pronto para receber um
  esqueleto", "A parte X ainda não segue nenhum osso", "Defina um pivô no ombro de Braço
  esquerdo antes de criar o movimento", "Separe a seleção em uma nova camada".
- **Tutorial "Artista Supremo"**: avatar SVG + balão de fala em 6 passos (desenhar → separar →
  pivô → ossos → animar → exportar), com "Próximo", "Pular" e "Desativar dicas". Aparece só na
  primeira abertura (preferência em `localStorage`) e pode ser reaberto pelo botão "Reabrir
  tutorial".
- **Atalhos configuráveis**: mapa de teclas no store (persistido em `localStorage`), editor com
  captura de tecla, troca automática em caso de conflito e "Restaurar padrão". A tecla atual
  aparece nos botões da barra de ferramentas e no indicador da ferramenta ativa no canvas
  ("PINCEL", "OSSO", "MOVER TELA"…).
- Avisos (toasts) discretos, no máximo dois, fora da área da arte; janelas modais apenas sob
  demanda ("Novo documento", "Salvar como", "Atalhos" e "Guia rápido").
- Tema escuro de baixo ruído visual, textos em português e rótulos sem jargão desnecessário.

**Exportação**
- PNG do quadro atual (fundo transparente, dimensões do documento × escala).
- Spritesheet PNG + JSON (colunas automáticas ou manuais, espaçamento, escala, fps, loop,
  retângulos por quadro) e pré-visualização nas dimensões finais.
- Sequência de quadros em ZIP (store-only; o ZIP é validado com `unzip -t` nos testes).
- Nomes de arquivo normalizados (sem acentos/espaços).

**Documento**
- Salvamento/abertura local em `.cflow.json` (JSON legível com PNGs embutidos recortados) e
  `.cflow.zip` (pacote `doc.json` + `rasters/*.png`).
- **Salvar como** com nome + formato, prévia do nome final e renomeação do documento (o `Ctrl+S`
  seguinte usa o novo nome).
- Normalização defensiva na abertura: referências a ossos inexistentes são removidas, ciclos de
  parentesco quebrados, ids duplicados regenerados, chaves fora da duração descartadas, valores
  fora de faixa limitados.

---

## 5. Limitações conhecidas (honestas)

- **Transformação rígida**: não há skinning, pesos, deformação de malha, IK nem física. Cada
  camada segue um único osso. É o recorte combinado para o MVP.
- **Interpolação linear** apenas; não há curvas de aceleração, editor de curvas nem stepping por
  chave.
- **Desenho em camada vinculada a osso no modo Animação**: o traço é gravado no espaço de repouso
  da arte e depois transformado pelo osso; visualmente o resultado é a arte original + o traço
  (sem perda perceptível), mas para pixels exatamente fiéis ao pincel, desenhe no modo Repouso.
  Em camadas com cels (quadro a quadro) o traço no modo Animação é pixel-exato no quadro.
- **Seleção retangular** não move pixels: ela separa para uma nova camada, apaga ou cancela. Não
  há transformação livre (mover/escalar/rotacionar seleção), laço, varinha ou máscaras.
- **Um osso por camada**; não há controladores, restrições, ossos "deformadores" ou bibliotecas
  de rig.
- **Redimensionar o documento** ancora a arte no canto superior esquerdo e pode cortar o que
  excede o novo tamanho (há aviso e `Ctrl+Z`).
- **PNG importado maior que o documento** é cortado nas bordas.
- **Spritesheet** usa grade uniforme com o quadro inteiro do documento (sem trim automático por
  quadro); o JSON permite fatiar no motor. Sem atlas packer.
- **Arquivo de projeto** é JSON com PNGs em base64 (simples e inspecionável, mas pesado para
  documentos grandes). Não há salvamento automático nem múltiplos documentos abertos.
- **Sem exportação de vídeo/GIF** e sem preview em tela cheia.
- Fora do escopo por decisão: IA generativa, separação automática por IA, marketplace, plugins,
  colaboração em tempo real, nuvem, contas, efeitos profissionais, ferramentas vetoriais
  completas, simulação física, composição avançada.

---

## 6. Problemas técnicos encontrados e como foram tratados

1. **Precisão ao re-parentalizar ossos**: `reparentBone` arredondava a origem local para 3 casas,
   deslocando o osso em ~3e-4 px (o teste "reparenta sem mover" falhou). Corrigido guardando a
   origem local com precisão total; apenas chaves e pivôs são arredondados (2–4 casas).
2. **Entradas corrompidas em arquivos de projeto**: o normalizador aceitava objetos sem `id`/
   `name` como camadas. Passou a ignorá-los, além de já quebrar ciclos de parentesco,
   regenerar ids duplicados e descartar chaves fora da duração.
3. **Uso de `structuredClone`/`performance`/DOM no núcleo**: todo o núcleo (`src/model`) foi
   mantido puro para rodar em Node; a serialização de projetos e o histórico usam apenas dados
   planos e `structuredClone` (Node 20+ e navegadores modernos).
4. **Histórico com rasters**: para que `Ctrl+Z` desfaça também traços e separações sem copiar
   imagens inteiras a cada snapshot, cada traço clona o canvas da camada antes de mutar
   (copy-on-write), e os snapshots compartilham os demais canvases por referência.
5. **Zoom na roda do mouse**: o listener precisa ser não-passivo (`{ passive: false }`) para
   `preventDefault`; foi registrado via `addEventListener` no canvas.
6. **Teclas de atalho x campos numéricos**: com um campo numérico focado, setas e espaço eram
   consumidos pelo campo e os atalhos não funcionavam. `Enter` agora confirma e libera o foco,
   e os atalhos são ignorados enquanto o usuário digita.
7. **Snapshots do Chrome/Playwright e seletores ambíguos do teste**: o teste E2E encontrou dois
   `input[type=file]` no cabeçalho e dois `<header>`; os seletores foram corrigidos (os botões
   "Abrir projeto" e "Importar PNG" são distintos na interface).
8. **`buildZip` tipado com `ArrayBuffer` explícito** para compatibilidade com o tipo
   `BlobPart` do TypeScript 5.9.

---

## 7. Resultados dos testes (última execução)

| Suíte | Resultado | Conteúdo |
| --- | --- | --- |
| `npm test` (Vitest, Node) | **68 / 68** | matemática afim; hierarquia e poses de ossos; deltas de camadas vinculadas; ciclos/pais ausentes; conversão doc↔local; amostragem de chaves (limites, espera, linear); camadas (criar, mover, excluir, marcar parte, pivô, vínculo); cels (semântica de espera); ossos (remover com reconexão, re-parentalizar sem mover, origem/ponta em coordenadas do doc); chaves (upsert, clamp, remoção, poda por duração, pose copy/paste); normalização/serialização (round-trip, doc inválido, reparos); plano de renderização (ordem, visibilidade, repouso x animação, cels, onion); layout de spritesheet; nomes de arquivo; CRC32; escritor ZIP (estrutura + `unzip -t` real); fluxo (status e sugestões); documento de demonstração; clipes de ação (normalização, ordenação, remoção, `getClipAtFrame`, round-trip e migração de arquivos antigos); atalhos (tokens, formatação, troca em conflito, sanitização) |
| `scripts/smoke.mjs` (Playwright) | **30 / 30** | carregamento sem erros; mascote renderizado; reprodução avança quadros; pincel altera pixels; desfazer restaura; refazer reaplica; salvar com estrutura completa (6 camadas, 6 ossos, 6 trilhas, 30 chaves, 6 rasters); nova camada; reabrir restaura; spritesheet PNG+JSON (3232×3232, 24 quadros, 5×5, padding 8, fps 12, retângulos conferidos); PNG do quadro 640×640 com alfa 0 no canto e conteúdo opaco; sequência `.zip` com 24 PNGs nomeados e `unzip -t` sem erros; importar PNG como camada e desfazer; separar seleção cria camada e desfazer restaura; novo documento 640×640; zero erros de JavaScript |
| `scripts/smoke-rig.mjs` (Playwright) | **14 / 14** | separar cabeça; pivô posicionado pelo clique (erro ≤ 1 px); sugestão "Criar osso no pivô"; osso criado e vinculado; arrasto cria osso filho e vincula parte; editar rotação grava chave; segunda pose em outro quadro; reprodução com ossos (quadro 10 → 18); pose animada difere do repouso; ativar quadro a quadro; desenhar cria cel no quadro correto (2 cels); trilha de cels na timeline; zero erros de JavaScript |

> Os dois roteiros de fumaça (`npm run test:e2e`) exigem um navegador instalado
> (`npx playwright install chromium`) e foram executados pela última vez na versão anterior à
> revisão da demo/atalhos; a suíte Vitest (`npm test`) é a validação automatizada sempre disponível.

Além dos testes, o E2E exporta artefatos reais em `.smoke/` (fora do controle de versão):
`sheet.png`, `sheet.json`, `frame.png`, `frames.zip`, `projeto.cflow.json` e capturas de tela de
cada etapa.

---

## 8. Fora do escopo (não implementado de propósito)

IA generativa, separação automática por IA, marketplace, plugins, colaboração em tempo real,
nuvem, contas, efeitos visuais profissionais, ferramentas vetoriais completas, simulação física,
ferramentas avançadas de composição e clones completos de Krita/Aseprite/Toon Boom/Moho.
