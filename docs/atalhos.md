# Atalhos de teclado

Lista completa de atalhos do Creative Flow 2D. Todos são **configuráveis**: abra **Atalhos** no topo
da tela (`Keyboard`), clique em **Alterar** e pressione a combinação desejada. Se a tecla já estiver
em uso, as duas ações trocam de atalho — nunca ficam duas ferramentas disputando a mesma tecla.

Os atalhos ficam salvos no `localStorage` do navegador (chave `cflow_shortcuts`) e valem só para
aquele navegador. **Restaurar padrão** devolve a tabela original.

> Os atalhos funcionam com o editor em foco e não disparam enquanto você digita em um campo de texto.

---

## Ferramentas (padrão)

| Atalho | Ação |
|--------|------|
| `S` | Seleção retangular |
| `B` | Pincel |
| `L` | Lápis pixel-perfect |
| `E` | Borracha |
| `C` | Círculo / elipse |
| `R` | Retângulo |
| — | Linha reta (sem atalho por padrão) |
| `G` | Balde de tinta |
| `I` | Conta-gotas |
| `M` | Varinha mágica |
| `K` | Ossos |
| `J` | Pivô da parte |
| `H` | Mover a tela (pan) |

A ferramenta ativa aparece na barra flutuante do canvas junto da tecla atual. A tecla também é
mostrada no canto de cada botão da barra de ferramentas.

> **Exemplo de redefinição:** quer mover a tela com `M`? Abra **Atalhos**, clique em *Alterar* em
> "Mover a tela" e pressione `M`. A varinha mágica passa a usar `H` automaticamente.

---

## Navegação e reprodução

| Atalho | Ação |
|--------|------|
| `Espaço` | Reproduzir / pausar a animação |
| `←` / `→` | Quadro anterior / próximo |
| `Home` / `End` | Primeiro / último quadro |
| `1` … `6` | Ir para a etapa do fluxo (Arte, Camadas, Partes, Esqueleto, Animação, Exportar) |
| `F` | Ajustar o documento à tela (zoom fit) |

Setas, `Home`/`End` e `1`–`6` são fixos (não aparecem na tela de atalhos).

---

## Arquivo

| Atalho | Ação |
|--------|------|
| `Ctrl + S` | Salvar o projeto no computador |
| `Ctrl + Shift + S` | **Salvar como** (nome + formato `.cflow.json` / `.cflow.zip`) |

---

## Histórico

| Atalho | Ação |
|--------|------|
| `Ctrl + Z` | Desfazer |
| `Ctrl + Shift + Z` | Refazer |

---

## Interface

| Atalho | Ação |
|--------|------|
| `Esc` | Fechar diálogos / cancelar a captura de um atalho |

---

## Observações importantes

- **Um osso por camada:** cada camada pode estar vinculada a apenas um osso.
- **Interpolação linear** entre chaves (sem editor de curvas de easing).
- **Sem skinning, IK ou deformação:** as transformações são rígidas.
- **Fundo transparente:** o documento nunca tem fundo sólido.
- **Projeto local:** os arquivos `.cflow.json` / `.cflow.zip` ficam no seu computador; o
  autossave usa o `localStorage` do navegador.

---

## Próximos passos

Para detalhes de cada etapa, leia [Fluxo completo](./fluxo-completo.md), [Esqueleto](./esqueleto.md)
e [Animação](./animacao.md). Para formatos de arquivo, veja [Formatos](./formatos.md).
