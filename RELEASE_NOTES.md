# Creative Flow 2D — v0.1.0 (MVP industrial)

Editor 2D no navegador para desenhar, separar partes, montar esqueleto rígido, animar e exportar
para Godot 4.x — tudo em um único documento local, sem nuvem.

## Destaques

- Fluxo guiado em 6 etapas: Arte → Camadas → Partes → Esqueleto → Animação → Exportar.
- Desenho: pincel, lápis pixel-perfect, borracha, formas, balde de tinta, conta-gotas e varinha
  mágica, com seleção retangular e "separar em nova camada".
- Rig rígido com hierarquia de ossos, pivôs por parte, poses por quadro e quadro a quadro (cels),
  incluindo onion skin.
- Linha do tempo com **clipes de ação** nomeados e faixa colorida; o exemplo do lutador traz
  72 quadros a 12 fps em 8 clipes (Idle, Andar, Soco direita, Soco esquerda, Chute direita,
  Chute esquerda, Desviar, Golpe corpo a corpo).
- Exportação: PNG do quadro, spritesheet PNG + JSON, sequência de quadros em ZIP e pacote Godot
  (spritesheet + JSON + GDScript).
- Projeto em `.cflow.json` (legível, PNGs embutidos) ou `.cflow.zip` (compactado), com
  **Salvar como** (nome + formato) e autossave local.
- Tutorial "Artista Supremo" em 6 passos e **atalhos de teclado configuráveis**, com a tecla atual
  visível na barra de ferramentas.
- Desfazer/refazer em 60 níveis e normalização defensiva ao abrir arquivos (ciclos, ids, chaves
  fora da duração, clipes inválidos).

## Requisitos

- Node.js 20+ para build; navegador moderno com Canvas 2D.

```bash
npm install
npm run dev     # http://localhost:8000
npm test        # 68 testes
npm run build
```

## Limitações conhecidas

- Transformação rígida: sem skinning, IK ou deformação de malha; um osso por camada.
- Interpolação linear entre chaves (sem editor de curvas de easing).
- Um documento por vez; projeto local (sem contas, nuvem ou colaboração).

## Licença

MIT — veja [LICENSE](./LICENSE).
