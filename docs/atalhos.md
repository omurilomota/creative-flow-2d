# Atalhos de teclado

Lista completa de atalhos do Creative Flow 2D. Os atalhos funcionam quando o editor está em foco (clique na tela antes de usá-los).

> Alguns atalhos são padrão do navegador (ex.: `Ctrl+S` salvar pode disparar o diálogo de "salvar página" em alguns navegadores); preferimos os comandos internos do editor quando disponíveis.

---

## Ferramentas

| Atalho | Ação |
|--------|------|
| `B` | Pincel |
| `L` | Lápis |
| `E` | Borracha |
| `S` | Seleção |
| `K` | Ossos |
| `J` | Pivô |
| `H` | Mover tela (pan) |
| `F` | Ajustar à tela (zoom fit) |

---

## Navegação e reprodução

| Atalho | Ação |
|--------|------|
| `Espaço` | Reproduzir / pausar a animação |
| `←` | Quadro anterior |
| `→` | Próximo quadro |
| `1` … `6` | Selecionar a etapa do fluxo (Arte, Camadas, Partes, Esqueleto, Animação, Exportar) |

---

## Histórico

| Atalho | Ação |
|--------|------|
| `Ctrl + Z` | Desfazer |
| `Ctrl + Shift + Z` | Refazer |

---

## Arquivo

| Atalho | Ação |
|--------|------|
| `Ctrl + N` | Novo documento |
| `Ctrl + O` | Abrir projeto (.cflow.json) |
| `Ctrl + S` | Salvar projeto no computador |

---

## Interface

| Atalho | Ação |
|--------|------|
| `Esc` | Fechar diálogos / cancelar ação em andamento |
| `F1` | Abrir guia rápido (diálogo "Ajuda") |

---

## Observações importantes

- **Um osso por camada:** no MVP, cada camada pode estar vinculada a apenas um osso.
- **Interpolação linear:** entre duas chaves, o movimento é em velocidade constante (sem editor de curvas de easing).
- **Sem skinning, IK ou deformação:** transformações são rígidas (os ossos movem a camada inteira, não deformam o desenho).
- **Fundo transparente:** o documento nunca tem fundo sólido; todas as exportações usam transparência.
- **Projeto local:** os arquivos `.cflow.json` / `.cflow.zip` ficam no seu computador; não há nuvem nem sincronização automática.

---

## Próximos passos

Imprima ou marque esta página para consulta rápida. Para detalhes de cada etapa, leia [Fluxo completo](./fluxo-completo.md), [Esqueleto](./esqueleto.md) e [Animação](./animacao.md). Para formatos de arquivo, veja [Formatos](./formatos.md).
