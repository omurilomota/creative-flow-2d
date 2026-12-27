# Pipeline de Produção de Assets — Creative Flow 2D

**Projeto:** Creative Flow 2D  
**Objetivo:** pipeline reproduzível para criar pacotes de assets 2D prontos para venda na itch.io e uso no Godot.  
**Licença do código:** MIT (código aberto). Conteúdo artístico: comercial.  

---

## Visão Geral

Este pipeline transforma uma ideia de personagem ou cenário em um asset comercial completo: conceito → revisão → preparação de partes → animação com pivôs e ossos no Creative Flow 2D → cenários → validação → exportação → documentação e demonstração.

Cada asset segue as mesmas 9 etapas, garantindo qualidade consistente e entregas previsíveis.

---

## 1. Definir Direção Artística

Antes de desenhar qualquer pixel, estabelece-se o estilo visual do pacote.

**Ações:**
- Escolher o estilo: pixel art 16×16, pixel art 32×32, ou vetorial 2D limpo.
- Definir paleta de cores (máximo 16 cores por personagem, para manter coesão).
- Definir proporções: herói com cabeça grande (chibi) ou proporções realistas 8 cabeças.
- Definir fonte de luz: luz vinda de cima à esquerda (sombra projetada para baixo à direita).
- Criar um "style guide" de uma página com: paleta, tamanhos de canvas, regras de contorno, regras de sombra.

**Exemplo concreto (Primeiro Pacote):**
- Estilo: pixel art 16×16, ampliado 4× no Godot.
- Paleta do herói: pele #E0AC69, cabelo #5D4037, roupa #3E2723, detalhes #FFB300.
- Tamanho do canvas do herói: 32×32 pixels (inclui espaço para animação de salto).

**Critério de aprovação:** style guide aprovado por escrito (arquivo `style-guide.md`) antes de iniciar qualquer conceito.

---

## 2. Criar Conceitos (IA ou Manual)

Produzir 2–3 variações visuais do personagem ou objeto.

**Ações:**
- Desenhar esboços rápidos (manual no papel/tablet ou gerar com IA de referência).
- Definir silhueta: o personagem deve ser reconhecível apenas pela silhueta preenchida.
- Definir pose base (idle frontal ou de 3/4).
- Para inimigos: garantir contraste visual com o herói (cores opostas, forma diferente).

**Exemplo concreto:**
- Conceito A: herói cavaleiro com armadura leve e espada.
- Conceito B: herói mágico com capa e cajado.
- Conceito C: herói arqueiro com capuz e arco.

**Critério de aprovação:** pelo menos um conceito escolhido e assinado; os outros arquivados como referência.

---

## 3. Selecionar e Revisar

Escolher o conceito final e revisar detalhes antes da produção.

**Ações:**
- Revisar proporções, paleta e silhueta contra o style guide.
- Verificar se o conceito funciona em animação (membros separados, cabeça distinguível do corpo).
- Aprovar com o responsável pelo produto.

**Artefato:** `conceito-aprovado.png` + notas de revisão.

---

## 4. Preparar Personagens, Separar Partes, Organizar Camadas

Quebrar o personagem em partes independentes para animação por ossos.

**Ações:**
- Separar em camadas: cabeça, cabelo, torso, braço esquerdo, braço direito, perna esquerda, perna direita, arma, capa, sombra.
- Nomear camadas seguindo padrão: `hero_head`, `hero_hair`, `hero_torso`, `hero_arm_L`, `hero_arm_R`, `hero_leg_L`, `hero_leg_R`, `hero_weapon`, `hero_shadow`.
- Agrupar partes em pastas dentro do projeto do Creative Flow 2D.
- Manter cada parte em canvas separado ou em camadas organizadas no mesmo arquivo.

**Exemplo concreto:**
- Arquivo: `hero.cflow.json`
- Camadas: `head`, `hair_front`, `hair_back`, `torso`, `arm_L_upper`, `arm_L_lower`, `arm_R_upper`, `arm_R_lower`, `leg_L_upper`, `leg_L_lower`, `leg_R_upper`, `leg_R_lower`, `sword`, `cape`, `shadow`.

**Critério de aprovação:** todas as partes nomeadas e sem overlap acidental que prejudique a animação.

---

## 5. Criar Pivôs, Ossos e Animações no Creative Flow 2D

Configurar a estrutura de animação do personagem.

**Ações:**
- Colocar pivôs (pontos de ancoragem) em cada parte:
  - Cabeça: centro do queixo/pescoço.
  - Braços: ombro.
  - Pernas: quadril.
  - Arma: punho.
- Criar ossos hierárquicos: quadril → pernas; torso → braços e cabeça.
- Animar no Creative Flow 2D usando keyframes por osso (rotação, translação, escala).
- Exportar cada animação como sequência de quadros ou dados de osso.

**Animações obrigatórias por personagem:**
1. `idle` — respiração leve, 8 quadros, loop.
2. `walk` — caminhada, 8 quadros, loop, deslocamento horizontal.
3. `run` — corrida, 6 quadros, loop, mais rápido que walk.
4. `jump` — salto, 4 quadros, não loop (subida + queda).
5. `attack` — ataque, 5 quadros, não loop, retorno ao idle.

**Critério de aprovação:** animação reproduzida no Creative Flow 2D sem "estralo" (partes se separando visualmente) e pivôs alinhados.

---

## 6. Produzir Cenários e Elementos

Criar tilesets, objetos de cenário e acessórios.

**Ações:**
- Definir grade de tiles (ex: 16×16 ou 32×32 pixels).
- Criar tiles de chão, parede, plataforma, decoração.
- Criar objetos interativos: baú, portal, alavanca, plataforma móvel.
- Organizar camadas: background, meio (colisão), foreground.
- Exportar tileset como imagem única (spritesheet de tiles) + JSON de metadados (opcional).

**Exemplo concreto:**
- Cenário: floresta mágica.
- Tiles: grama, terra, pedra, água, árvore, arbusto.
- Objetos: baú de tesouro (idle + open), portal brilhante (loop), tocha (animação de fogo 4 quadros).

---

## 7. Validar Visual e Tecnicamente

Testar o asset antes de exportar para venda.

**Checklist visual:**
- [ ] Cores dentro da paleta aprovada.
- [ ] Sem pixels soltos ou artefatos de compressão.
- [ ] Silhueta reconhecível.
- [ ] Animações suaves, sem partes saindo do lugar.

**Checklist técnico:**
- [ ] Pivôs alinhados (não há deslocamento estranho entre quadros).
- [ ] Tamanho do canvas consistente dentro de cada animação.
- [ ] Arquivos .cflow.json abrem corretamente no Creative Flow 2D.
- [ ] Spritesheets PNG exportadas com fundo transparente.
- [ ] Importação no Godot 4 funciona (spritesheet sliced corretamente).

**Artefato:** `validacao-checklist.md` preenchido e assinado.

---

## 8. Exportar em Formatos Adequados

Gerar todos os arquivos que compõem o pacote comercial.

**Formatos de entrega:**
- `spritesheets/` — PNGs com fundo transparente, organizados por animação (`hero_idle.png`, `hero_walk.png`, etc.).
- `project/` — arquivos `.cflow.json` editáveis do Creative Flow 2D.
- `demo/` — projeto Godot 4 de demonstração (cena pronto para rodar).
- `docs/` — documentação de uso (README, guia de importação, lista de animações).
- `previews/` — GIFs de animação e imagens de capa para itch.io e Pinterest.

**Organização de pastas (exemplo):**
```
creature-hero-pack/
├── spritesheets/
│   ├── hero_idle.png
│   ├── hero_walk.png
│   ├── hero_run.png
│   ├── hero_jump.png
│   └── hero_attack.png
├── project/
│   └── hero.cflow.json
├── demo/
│   └── godot/ (projeto Godot 4)
├── docs/
│   └── README.md
└── previews/
    ├── hero_idle.gif
    └── hero_walk.gif
```

---

## 9. Criar Documentação e Demonstrações

**Documentação mínima (docs/README.md):**
- O que contém o pacote.
- Como importar no Godot 4 (passo a passo).
- Lista de animações e quadros por animação.
- Tamanho dos sprites e escala recomendada.
- Licença de uso (permitido em jogos comerciais, proibido revender assets brutos).
- Créditos: produzido com Creative Flow 2D (MIT).

**Demonstração:**
- Projeto Godot 4 com o herói colocado em uma cena de plataforma.
- Script de movimento básico (andar, pular, atacar) já conectado às animações.
- Câmera seguindo o personagem.
- Exportação web para testar no navegador.

---

## Critérios de Qualidade para Aprovar Cada Asset

| Critério | Exigência |
|---|---|
| Consistência de estilo | Segue o style guide (paleta, proporções, fonte de luz). |
| Pivôs corretos | Animação sem deslocamento indesejado entre quadros. |
| Loop perfeito | idle, walk e run são loopáveis sem salto visual. |
| Fundo transparente | PNGs com canal alfa, sem fundo branco/preto. |
| Arquivo editável | .cflow.json abre no Creative Flow 2D sem erros. |
| Godot pronto | Importa e anima no Godot 4 sem ajuste manual de pivot. |
| Documentação | README com instruções de importação e licença. |

---

## Ferramentas Necessárias

| Categoria | Ferramenta | Uso |
|---|---|---|
| Editor de animação | Creative Flow 2D | Pivôs, ossos, animações, exportação .cflow.json |
| Edição de imagem | Aseprite / Photoshop / GIMP / Krita | Pixel art, conceito, spritesheets |
| Conceito (opcional) | IA generativa / Midjourney / Stable Diffusion | Referências visuais rápidas |
| Game engine | Godot 4.x | Importação, teste, demonstração |
| Documentação | Markdown (VS Code / Obsidian) | README, docs de uso |
| Divulgação | Pinterest + Canva | Pins, capas, GIFs promocionais |
| Venda | itch.io | Hospedagem e venda dos pacotes |

---

## Tempo Estimado por Asset

| Atividade | Tempo estimado |
|---|---|
| Direção artística + style guide | 2–4 horas |
| Conceitos (2–3 variações) | 4–6 horas |
| Preparação de partes e camadas | 3–5 horas |
| Pivôs, ossos e animação (5 animações) | 6–10 horas |
| Cenários e elementos | 4–8 horas |
| Validação visual e técnica | 1–2 horas |
| Exportação e organização de pastas | 1–2 horas |
| Documentação e demonstração Godot | 3–5 horas |
| **Total por personagem completo** | **24–42 horas** |

**Meta:** produzir 1 pacote completo (herói + inimigo + cenário + demo) a cada 60–90 dias, trabalhando meio período.

---

## Controle de Versão

Cada pacote recebe um número de versão: `v1.0.0` (lançamento), `v1.1.0` (correção de animação), `v2.0.0` (novas animações ou direções). O changelog fica em `docs/CHANGELOG.md`.
