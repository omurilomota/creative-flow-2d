# Proposta do Primeiro Pacote Comercial — Creative Flow 2D

**Projeto:** Creative Flow 2D  
**Produto:** Pacote "Herói da Floresta — Starter Pack"  
**Plataforma de venda:** itch.io  
**Engine alvo:** Godot 4.x  
**Escopo mínimo:** 1 personagem jogável completo (começar com 1 personagem)  
**Licença do código:** MIT (código aberto, não vender o código). Conteúdo artístico: comercial.  

---

## 1. Visão Geral

O primeiro pacote comercial será um herói de plataforma 2D com animações completas, um inimigo compatível, objetos de cenário e uma cena demonstrativa no Godot. O objetivo é validar o mercado na itch.io com um produto completo, coeso e pronto para uso, com preço acessível (R$ 89 versão Full).

---

## 2. Primeiro Personagem — "Lira, a Guardiã da Floresta"

### Descrição Visual

Lira é uma jovem guardiã de uma floresta mágica. Ela é ágil, usa roupas leves de viagem e carrega uma pequena espada curta. O design prioriza leitura rápida em pixel art 16×16, com silhueta distinta (capa fluente e cabelo preso em um coque).

### Estilo

- Pixel art 16×16 (canvas 32×32 para animações com salto).
- Ampliado 4× no Godot (16×16 → 64×64 na tela).
- Fonte de luz: acima e à esquerda. Sombras projetadas para baixo à direita.
- Contornos pretos finos (1 pixel) apenas nas bordas externas, sem contorno interno excessivo.

### Paleta de Cores (16 cores máximas)

| Função | Cor | Hex |
|---|---|---|
| Pele | Bege claro | #E0AC69 |
| Cabelo | Castanho escuro | #5D4037 |
| Roupas principais | Marrom terroso | #3E2723 |
| Detalhes da roupa | Ocre escuro | #795548 |
| Capa | Verde floresta | #2E7D32 |
| Espada (lâmina) | Prata | #CFD8DC |
| Espada (cabo) | Marrom | #5D4037 |
| Botas | Marrom escuro | #3E2723 |
| Olhos | Ambar | #FFB300 |
| Sombra | Preto transparente 40% | #000000 (alpha 40%) |
| Destaque cabelo | Castanho claro | #8D6E63 |
| Destaque roupa | Marrom claro | #A1887F |
| Linha de contorno | Preto | #000000 |
| Fundo transparente | Transparente | #00000000 |

### Proporções

- Cabeça: 1/4 da altura total (estilo chibi simplificado).
- Tronco: 1/3 da altura.
- Pernas: 1/3 da altura.
- Braços: chegam até o quadril em idle.

---

## 3. Animações do Personagem

Todas as animações são produzidas no Creative Flow 2D com pivôs e ossos, exportadas como spritesheets PNG.

| Animação | Quadros | Loop | Descrição | Uso no Godot |
|---|---|---|---|---|
| `idle` | 8 | Sim | Respiração leve, pequena oscilação da capa e cabelo. | Parado no chão. |
| `walk` | 8 | Sim | Caminhada moderada, balanço de braços e pernas. | Movimento horizontal. |
| `run` | 6 | Sim | Corrida mais rápida, passos maiores, corpo mais inclinado. | Corrida com shift. |
| `jump` | 4 | Não | Agachamento, subida, apex, queda. | Salto com espaço. |
| `attack` | 5 | Não | Golpe de espada curta, retorno ao idle. | Ataque com clique. |

**Total de quadros do herói:** 31 quadros.

### Pivôs e Ossos (exemplo no Creative Flow 2D)

- `hip` (quadril): pivô central das pernas e base do torso.
- `spine` (coluna): conecta quadril ao torso.
- `head` (cabeça): pivô no pescoço, segue o torso com pequeno atraso.
- `hair` (cabelo): pivô na cabeça, física secundária simples em walk/run.
- `arm_L` / `arm_R` (braços): pivô nos ombros.
- `leg_L` / `leg_R` (pernas): pivô no quadril.
- `sword` (espada): pivô na mão direita.
- `cape` (capa): pivô nas costas, balanço independente.

---

## 4. Inimigo — "Lobo Sombrio"

### Descrição Visual

Lobo de quatro patas com pelagem escura e olhos brilhantes. Visualmente compatível com Lira: mesma paleta de sombras, mesma fonte de luz, mesma escala de pixel art. Tamanho um pouco maior que Lira para transmitir ameaça.

### Estilo e Cores

- Pelagem: #263238 (cinza escuro azulado).
- Olhos: #FF5252 (vermelho brilhante).
- Focinho e patas: #455A64.
- Sombra: preto transparente 40%.

### Animações do Inimigo

| Animação | Quadros | Loop | Descrição |
|---|---|---|---|
| `idle` | 6 | Sim | Respiração, movimento de orelha e rabo. |
| `walk` | 8 | Sim | Trote em direção ao jogador. |
| `attack` | 4 | Não | Investida com mordida. |
| `die` | 6 | Não | Cai ao ser derrotado. |

**Total de quadros do inimigo:** 24 quadros.

---

## 5. Objetos e Acessórios

### Baú de Tesouro

- Estados: fechado (idle), aberto (com brilho de partículas).
- Quadros: 4 (fechado) + 4 (abertura) + 4 (aberto com brilho loop).
- Cores: madeira #5D4037, detalhes dourados #FFB300.

### Tocha de Parede

- Animação de fogo: 4 quadros, loop.
- Cores: chama #FF6F00, #FFB300; suporte #455A64.

### Plataforma Flutuante

- Tile 32×32, pedra com musgo.
- Sem animação (movimento programado no Godot).

---

## 6. Cenário Demonstrativo

### Nome: "Floresta Inicial"

- Tileset de 16×16: grama, terra, pedra, árvore, arbusto.
- Camadas: background (céu e árvores distantes), meio (chão e colisão), foreground (arbustos na frente).
- Objetos colocados: 1 baú, 2 tochas, 2 plataformas flutuantes.
- Inimigos colocados: 2 lobos sombrios (patrulhando).
- Herói: Lira posicionada no ponto de spawn.
- Câmera: segue o jogador com suavização.
- Tela inicial simples com "Pressione ESPAÇO para começar".

### Objetivo da cena

Demonstrar que o pacote funciona no Godot: o jogador anda, pula, ataca, interage com o baú e derrota lobos.

---

## 7. Spritesheets e Arquivos PNG Organizados

### Estrutura de pastas de entrega

```
lira-starter-pack/
├── spritesheets/
│   ├── lira_idle.png        (32x32 x 8 quadros = 256x32)
│   ├── lira_walk.png        (32x32 x 8 quadros)
│   ├── lira_run.png         (32x32 x 6 quadros)
│   ├── lira_jump.png        (32x32 x 4 quadros)
│   ├── lira_attack.png      (32x32 x 5 quadros)
│   ├── wolf_idle.png        (48x48 x 6 quadros)
│   ├── wolf_walk.png        (48x48 x 8 quadros)
│   ├── wolf_attack.png      (48x48 x 4 quadros)
│   ├── wolf_die.png         (48x48 x 6 quadros)
│   ├── chest.png            (32x32 x 4 quadros fechado + aberto)
│   ├── torch.png            (16x32 x 4 quadros fogo)
│   └── tileset_forest.png   (16x16 tiles, grade de colisão)
├── project/
│   ├── lira.cflow.json      (projeto editável do herói)
│   └── wolf.cflow.json      (projeto editável do inimigo)
├── demo/
│   └── godot/
│       ├── project.godot
│       ├── scenes/
│       │   ├── main.tscn
│       │   ├── lira.tscn
│       │   └── wolf.tscn
│       ├── scripts/
│       │   ├── lira.gd
│       │   └── wolf.gd
│       └── assets/ (cópia dos spritesheets)
├── docs/
│   ├── README.md
│   ├── guia-importacao-godot.md
│   ├── animacoes.md
│   └── LICENCA-USO.md
└── previews/
    ├── lira_idle.gif
    ├── lira_walk.gif
    ├── lira_attack.gif
    ├── wolf_walk.gif
    ├── cena_demo.gif
    └── capa_itchio.png
```

### Nomeação de arquivos

- Padrão: `<nome>_<animacao>.png` (ex: `lira_idle.png`).
- Tamanho dos quadros consistente dentro de cada spritesheet.
- Fundo transparente em todos os PNGs.

---

## 8. Arquivos de Projeto Editáveis (.cflow.json)

- `lira.cflow.json`: contém camadas, pivôs, ossos e keyframes de todas as 5 animações de Lira.
- `wolf.cflow.json`: contém camadas, pivôs, ossos e keyframes de todas as 4 animações do lobo.
- Esses arquivos permitem que o comprador modifique animações, troque cores ou crie novas variações no Creative Flow 2D sem precisar redesenhar do zero.
- Versionados como `v1.0.0` no primeiro lançamento.

---

## 9. Demonstração de Integração com Godot

### Cena principal (`main.tscn`)

- Node2D raiz com câmera (Camera2D) com suavização.
- TileMap com o tileset da floresta.
- Lira instanciada como personagem jogador.
- Script `lira.gd` com:
  - Movimento horizontal (setas / AD).
  - Salto (espaço).
  - Ataque (clique esquerdo ou tecla Z).
  - Máquina de estados simples (idle → walk → jump → attack).
- 2 lobos com patrulha simples entre dois pontos.
- Baú que abre quando Lira se aproxima e pressiona E.
- Tochas com animação de fogo via AnimatedSprite2D.

### Como testar

1. Abrir o projeto Godot em `demo/godot/`.
2. Pressionar F5 para rodar.
3. Andar com Lira, pular, atacar, abrir baú, derrotar lobo.

---

## 10. Documentação de Utilização

### docs/README.md

- Nome do pacote e versão.
- Conteúdo incluído (spritesheets, .cflow.json, demo Godot).
- Requisitos: Godot 4.x, Creative Flow 2D (opcional, para editar).
- Como importar os spritesheets no Godot (passo a passo com imagens).
- Como usar os arquivos .cflow.json no Creative Flow 2D.
- Lista de animações e quadros.
- Escala recomendada (4× para pixel art 16×16).
- Licença de uso comercial.

### docs/guia-importacao-godot.md

1. Copiar a pasta `spritesheets/` para `res://assets/spritesheets/` no seu projeto Godot.
2. Criar um `AnimatedSprite2D` para cada personagem.
3. Assignar a sprite correspondente (ex: `lira_idle.png`).
4. Configurar `hframes` conforme o número de quadros.
5. Criar `AnimationPlayer` para alternar entre animações (idle, walk, run, jump, attack).
6. Conectar ao script do jogador via `animation_player.play("walk")`.

### docs/animacoes.md

Tabela com cada animação, quantidade de quadros, FPS sugerido e se é loop.

| Animação | Quadros | FPS | Loop |
|---|---|---|---|
| lira_idle | 8 | 12 | Sim |
| lira_walk | 8 | 12 | Sim |
| lira_run | 6 | 15 | Sim |
| lira_jump | 4 | 10 | Não |
| lira_attack | 5 | 12 | Não |
| wolf_idle | 6 | 10 | Sim |
| wolf_walk | 8 | 12 | Sim |
| wolf_attack | 4 | 12 | Não |
| wolf_die | 6 | 10 | Não |

### docs/LICENCA-USO.md

- Permitido: usar em jogos comerciais e não-comerciais; modificar para seu jogo.
- Proibido: revender ou redistribuir os assets brutos (PNGs, .cflow.json) como pacote próprio.
- Crédito opcional: "Assets produzidos com Creative Flow 2D".

---

## 11. Escopo Mínimo para Validação (MVP)

**Começar com 1 personagem.**

| Item | Incluído no MVP? | Observação |
|---|---|---|
| 1 personagem (Lira) com 5 animações | Sim | Core do produto. |
| 1 inimigo (Lobo Sombrio) com 4 animações | Sim | Adiciona variedade e valor percebido. |
| Objetos (baú, tocha, plataforma) | Sim | Baixo custo, alto valor de cena. |
| Cenário demonstrativo (floresta) | Sim | Mostra o pacote em uso. |
| Spritesheets PNG | Sim | Essencial. |
| Arquivos .cflow.json editáveis | Sim | Diferencial da versão Full. |
| Demo Godot jogável | Sim | Prova de integração. |
| Documentação completa | Sim | Obrigatório para venda. |
| 2º personagem jogável | Não | Deixar para o segundo pacote. |
| Mais inimigos | Não | Deixar para o segundo pacote. |
| Mais cenários | Não | Deixar para o segundo pacote. |
| Sons e música | Não | Fora do escopo deste pacote (foco visual). |

### Critério de Sucesso do MVP

- Pacote publicado na itch.io com pelo menos 10 vendas nos primeiros 60 dias.
- Avaliação média ≥ 4 estrelas.
- Feedback de pelo menos 3 compradores sobre o que falta (informação para o próximo pacote).

---

## 12. Preço do Primeiro Pacote

| Versão | Conteúdo | Preço |
|---|---|---|
| Lite | Apenas spritesheets PNG | R$ 49 |
| Full | Spritesheets + .cflow.json + demo Godot + documentação | R$ 89 |
| Lançamento (primeiros 30 dias) | Full com 20% OFF | R$ 71 |

---

## 13. Cronograma do Primeiro Pacote

| Semana | Atividade |
|---|---|
| 1 | Direção artística, estilo guide, conceito de Lira |
| 2 | Preparação de partes, camadas e pivôs de Lira |
| 3 | Animações de Lira (idle, walk, run, jump, attack) |
| 4 | Inimigo lobo + objetos + cenário floresta |
| 5 | Exportação, organização de pastas, validação técnica |
| 6 | Demo Godot, documentação, previews GIF |
| 7 | Publicação na itch.io, pins no Pinterest, lançamento |
