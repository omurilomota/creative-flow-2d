# Creative Flow 2D — Plano de Release GitHub

Este documento organiza a sequência de release do projeto no GitHub.
O repositório **já está publicado** em <https://github.com/omurilomota/creative-flow-2d> (público,
branch principal `master`), com `LICENSE` (MIT) e `CONTRIBUTING.md` na raiz.

---

## 1. Milestones sugeridos

| Milestone | Versão | Foco | Status |
|---|---|---|---|
| **MVP Industrial** | `v0.1.0` | UI oficina industrial, export Godot, bugs críticos, demo lutador | Pronto para tag |
| **Animação polida** | `v0.2.0` | Clipes de ação, tutorial guiado, atalhos configuráveis, salvar como | Implementado (aguardando tag) |
| **Release pública** | `v1.0.0` | Documentação, testes Godot end-to-end, release GitHub | Planejado |

---

## 2. Issues sugeridas

### v0.1.0 — MVP Industrial

| # | Título | Labels | Descrição resumida |
|---|--------|--------|--------------------|
| 1 | Corrigir vazamento de memória em deleteLayer/removeAllCels | `bug`, `performance` | Rasters órfãos não eram removidos do mapa ao deletar camada ou cels |
| 2 | Corrigir histórico poluído por edição numérica de pose | `bug`, `ux` | Cada tecla gerava nível de undo; agora um pushHistory por osso/quadro |
| 3 | Remover código morto poseBoneToward | `refactor`, `cleanup` | Função órfã removida de document.ts |
| 4 | Export Godot (spritesheet + JSON + GDScript) | `feature`, `godot` | Pacote .zip pronto para importar no Godot 4.x |
| 5 | UI estilo oficina industrial | `ui`, `design` | Fundo preto, amarelo segurança, bordas duras, sem blur/gradiente |
| 6 | Demo de lutador de jogo de luta | `feature`, `demo` | 20 camadas, 10 ossos, 72 quadros em 8 clipes de ação |
| 7 | Ícone favicon profissional | `ui` | SVG com osso + pincel, estilo oficina |

### v0.2.0 — Animação polida

| # | Título | Labels | Descrição resumida |
|---|--------|--------|--------------------|
| 8 | Easing nas chaves de animação | `feature`, `animation` | linear, ease-in, ease-out, ease-in-out, step |
| 9 | Trim automático na exportação | `feature`, `export` | Recorta transparência por quadro na spritesheet |
| 10 | Autossave local (localStorage) | `feature`, `ux` | Debounce 2s, restauração ao abrir, aviso >4.5 MB |
| 11 | Clipes de ação na linha do tempo | `feature`, `animation` | Fatias nomeadas (`anim.clips`), faixa colorida e seletor no painel |
| 12 | Tutorial "Artista Supremo" | `feature`, `ux` | 6 passos guiados, preferência persistida, botão "Reabrir tutorial" |
| 13 | Atalhos configuráveis | `feature`, `ux` | Mapa no store, editor com captura de tecla, troca em conflito |
| 14 | Salvar como (nome + formato) | `feature`, `files` | Diálogo com `.cflow.json` / `.cflow.zip` e renomeação do documento |

---

## 3. Project Board — colunas sugeridas

| Coluna | Propósito |
|--------|-----------|
| **Backlog** | Issues não iniciadas |
| **To Do** | Próximas a fazer |
| **In Progress** | Em desenvolvimento |
| **Review** | Aguardando revisão/teste |
| **Done** | Concluído e merged |

---

## 4. Checklist de pré-release (v0.1.0)

- [x] `npx tsc --noEmit` — exit 0
- [x] `npm test` — **68/68** (52 do modelo/serialização/clipes + 8 de atalhos + 4 do pintor procedural + 4 do store/nomes de arquivo)
- [x] `npm run build` — `dist/` gerado com sucesso
- [x] `LICENSE` (MIT) e `CONTRIBUTING.md` presentes
- [x] Remote público configurado (`origin`)
- [ ] `npm run test:e2e` (Playwright) — exige navegador instalado (`npx playwright install chromium`)
- [ ] Export Godot validado no Godot 4.x (teste end-to-end feito com Godot 4.3)
- [ ] UI oficina industrial sem blur, sem gradiente, sem cores neon
- [ ] Demo lutador funcionando (idle, andar, socos, chutes, desviar, golpe)
- [ ] Merge na `master` e tag `v0.1.0` publicada

---

## 5. Como publicar a release

O remote já existe; falta apenas a tag e a release:

```bash
# 1. Garanta que a master está atualizada com o trabalho aprovado
git checkout master
git pull --ff-only

# 2. Rode a bateria de validação
./node_modules/.bin/tsc --noEmit && npm test && npm run build

# 3. Crie e envie a tag anotada
git tag -a v0.1.0 -m "Creative Flow 2D v0.1.0 — MVP industrial"
git push origin v0.1.0

# 4. Publique a release (notas prontas na seção 6 deste documento)
gh release create v0.1.0 --title "v0.1.0 — MVP industrial" --notes-file RELEASE_NOTES.md
```

> **Importante:** não marque a tag antes do merge na `master` — a tag deve apontar para o commit
> publicado, não para uma branch de trabalho.

---

## 6. Notas de release sugeridas (v0.1.0)

**Creative Flow 2D — MVP industrial**

Editor 2D no navegador para desenhar, separar partes, montar esqueleto rígido, animar e exportar
para Godot 4.x — tudo em um único documento local, sem nuvem.

**Destaques**

- Fluxo guiado em 6 etapas (Arte → Camadas → Partes → Esqueleto → Animação → Exportar).
- Ferramentas de desenho: pincel, lápis pixel-perfect, borracha, formas, balde, conta-gotas e
  varinha mágica, com seleção retangular e separação em camadas.
- Rig rígido com hierarquia de ossos, pivôs por parte, poses por quadro e quadro a quadro (cels).
- Linha do tempo com clipes de ação nomeados (72 quadros / 8 clipes no exemplo do lutador).
- Exportação: PNG do quadro, spritesheet PNG + JSON, sequência em ZIP e pacote Godot.
- Projeto em `.cflow.json` (legível) ou `.cflow.zip` (compactado), com **Salvar como**.
- Tutorial "Artista Supremo" em 6 passos e atalhos de teclado configuráveis.
- Autossave local, desfazer/refazer em 60 níveis e normalização defensiva ao abrir arquivos.

**Limitações conhecidas**

- Transformação rígida: sem skinning, IK ou deformação de malha.
- Interpolação linear entre chaves (sem editor de curvas).
- Um osso por camada; sem máscaras ou modos de mesclagem.

**Licença:** MIT.
