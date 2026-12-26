# Creative Flow 2D — Plano de Release GitHub

Este documento organiza a sequência de release do projeto no GitHub.  
O repositório está local (sem remote configurado ainda). Para publicar, siga os passos da seção "Como publicar".

---

## 1. Milestones sugeridos

| Milestone | Versão | Foco | Status |
|---|---|---|---|
| **MVP Industrial** | `v0.1.0` | UI oficina industrial, export Godot, bugs críticos, demo lutador | Pronto para tag |
| **Animação polida** | `v0.2.0` | Easing, trim automático, autossave, mais demos | Em andamento |
| **Release pública** | `v1.0.0` | Documentação, testes Godot end-to-end, release GitHub | Planejado |

---

## 2. Issues sugeridas (8 issues)

### v0.1.0 — MVP Industrial

| # | Título | Labels | Descrição resumida |
|---|--------|--------|--------------------|
| 1 | Corrigir vazamento de memória em deleteLayer/removeAllCels | `bug`, `performance` | Rasters órfãos não eram removidos do mapa ao deletar camada ou cels |
| 2 | Corrigir histórico poluído por edição numérica de pose | `bug`, `ux` | Cada tecla gerava nível de undo; agora um pushHistory por osso/quadro |
| 3 | Remover código morto poseBoneToward | `refactor`, `cleanup` | Função órfã removida de document.ts |
| 4 | Export Godot (spritesheet + JSON + GDScript) | `feature`, `godot` | Pacote .zip pronto para importar no Godot 4.x |
| 5 | UI estilo oficina industrial | `ui`, `design` | Fundo preto, amarelo segurança, bordas duras, sem blur/gradiente |
| 6 | Demo de lutador de jogo de luta | `feature`, `demo` | 10 partes, 10 ossos, animações idle/soco/chute (48 quadros) |
| 7 | Ícone favicon profissional | `ui` | SVG com osso + pincel, estilo oficina |

### v0.2.0 — Animação polida

| # | Título | Labels | Descrição resumida |
|---|--------|--------|--------------------|
| 8 | Easing nas chaves de animação | `feature`, `animation` | linear, ease-in, ease-out, ease-in-out, step |
| 9 | Trim automático na exportação | `feature`, `export` | Recorta transparência por quadro na spritesheet |
| 10 | Autossave local (localStorage) | `feature`, `ux` | Debounce 2s, restauração ao abrir, aviso >4.5 MB |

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

- [ ] `npx tsc --noEmit` — exit 0
- [ ] `npm test` — 44/45 passando (falha do `unzip` é ambiente Windows, não código)
- [ ] `npm run build` — `dist/index.html` gerado com sucesso
- [ ] Export Godot validado no Godot 4.x (teste end-to-end feito com Godot 4.3)
- [ ] UI oficina industrial sem blur, sem gradiente, sem cores neon
- [ ] Demo lutador de jogo de luta funcionando (idle, soco, chute)
- [ ] Ícone favicon profissional
- [ ] Commit limpo na branch master

---

## 5. Como publicar no GitHub

O repositório está local em `C:\Users\muril\Documentos\2d-creative-flow-mvp`. Para publicar:

```bash
# 1. No GitHub, crie um repositório público chamado "creative-flow-2d" (não inicialize com README)

# 2. No terminal local, adicione o remote:
git remote add origin https://github.com/SEU_USUARIO/creative-flow-2d.git

# 3. Envie a branch master:
git branch -M master
git push -u origin master

# 4. Crie a tag da release:
git tag v0.1.0
git push origin v0.1.0

# 5. No GitHub, vá em Releases → "Draft a new release", selecione a tag v0.1.0
```

---

## 6. Subagentes sugeridos para organizar o GitHub

Se quiser lançar subagentes para isso, aqui estão os papéis:

| Subagente | Papel | O que faria |
|-----------|-------|-------------|
| **GitHub Admin** | Configurar repositório | Criar remote, branches, protegê master, adicionar collaborators |
| **Issue Manager** | Criar issues | Abrir as 10 issues listadas acima com labels e milestones corretos |
| **Project Board** | Organizar board | Criar o project board com as 5 colunas e mover issues |
| **Release Manager** | Tagar e publicar | Criar tag v0.1.0, gerar release notes, publicar no GitHub Releases |
| **QA Tester** | Validar | Rodar tsc, testes, build, testar export no Godot antes de cada tag |

---

## 7. Estado atual do repositório

- Branch: `master`
- Último commit: `cdd4d82` (feat: corrigir problemas visuais UI industrial, demo luta e preparar release)
- 17 arquivos modificados no commit anterior
- Repositório: **local apenas** (sem remote GitHub configurado)

Quando você estiver pronto, me avise e eu te ajudo com os comandos exatos para publicar.