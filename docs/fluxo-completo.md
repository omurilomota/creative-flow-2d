# Fluxo completo

O Creative Flow 2D organiza o trabalho em **6 etapas**, acessíveis pelos teclas `1` a `6` no editor. Cada etapa tem um foco distinto e uma ferramenta principal. Entender a ordem é essencial: pular etapas (especialmente pivôs e esqueleto) resulta em animações difíceis de controlar.

As etapas são selecionadas no painel **Flow Rail** (barra de etapas) do editor.

---

## Visão geral das 6 etapas

| Etapa | Tecla | Ferramenta principal | Objetivo |
|-------|-------|----------------------|----------|
| 1. Arte | `1` | Pincel / Lápis / Borracha | Desenhar ou importar as partes |
| 2. Camadas | `2` | Seleção + painel de camadas | Organizar e ordenar as partes |
| 3. Partes | `3` | Pivô (`J`) | Definir pontos de rotação |
| 4. Esqueleto | `4` | Ossos (`K`) | Criar hierarquia e vincular camadas |
| 5. Animação | `5` | Pose por quadro | Criar chaves e animar |
| 6. Exportar | `6` | Painel de exportação | Gerar PNG, spritesheet, sequência, Godot |

---

## Etapa 1 — Arte

Nesta etapa você cria a matéria-prima da animação.

### O que fazer

- Desenhe cada parte do personagem com o **Pincel** (`B`), **Lápis** (`L`) ou **Borracha** (`E`).
- Ou importe imagens PNG como camadas (**Importar** no cabeçalho).
- Trabalhe com o fundo transparente (o documento nunca tem fundo sólido; exportações usam transparência).

### Boas práticas

- Desenhe cada membro separado (não o personagem inteiro em um traço só).
- Mantenha traços limpos e fechados quando possível, para facilitar a seleção posterior.
- Use camadas com nomes descritivos desde cedo (ex.: "Cabeça", "Braço Esq.").

---

## Etapa 2 — Camadas

A ordem das camadas determina o empilhamento visual: camadas superiores desenham sobre as inferiores.

### O que fazer

- Abra o painel **Camadas**.
- Crie uma camada para cada parte do personagem.
- Nomeie as camadas.
- Arraste camadas para reordenar (ex.: colocar a mão sobre o braço).
- Use **ocultar/mostrar** e **bloquear** para evitar edições acidentais.
- Use **Separar em nova camada** quando precisar dividir um desenho existente.

---

## Etapa 3 — Partes (pivôs)

O pivô define onde uma parte gira. Esta é uma das etapas mais importantes: pivôs mal colocados tornam a animação com ossos pouco natural.

### O que fazer

- Ative o modo **Repouso**.
- Selecione a ferramenta **Pivô** (`J`).
- Coloque o pivô de cada parte no ponto anatômico correto (ombro, cotovelo, quadril, etc.).
- Verifique pivôs em todas as partes antes de seguir para o esqueleto.

---

## Etapa 4 — Esqueleto

O esqueleto transforma partes independentes em um personagem animável.

### O que fazer

- No modo **Repouso**, selecione **Ossos** (`K`).
- Crie ossos ligando pivôs conectados (ombro → cotovelo → pulso; quadril → joelho → tornozelo).
- Os ossos formam uma árvore (hierarquia): mover um osso pai move os filhos.
- Vincule cada camada ao osso que a controla.

### Reparentalizar

Você pode mudar o pai de um osso/camada a qualquer momento (reparentalizar). Isso é útil para ajustar a hierarquia sem recriar ossos.

> Leia mais: [Esqueleto](./esqueleto.md)

---

## Etapa 5 — Animação

Agora o personagem pode ser colocado em movimento.

### O que fazer

- Mude para o modo **Animação**.
- No painel **Linha do tempo**, defina o quadro inicial.
- Mova os ossos para criar a primeira pose (chave automática).
- Avance quadros e crie novas poses (novas chaves).
- O editor interpola linearmente entre chaves (MVP).
- Use **onion skin** para ver os quadros anterior e seguinte como referência fantasma.
- Reproduza com `Espaço`; navegue com `←` → `→`.

### Conceitos-chave

- **Chave (keyframe):** quadro onde você define explicitamente a transformação de um osso.
- **Quadro:** unidade de tempo da animação (fps configurável no documento).
- **Easing:** curva de aceleração/desaceleração entre chaves (linear no MVP).
- **Onion skin:** visualização fantasma de quadros vizinhos para auxiliar o traçado do movimento.
- **Quadro-a-quadro (cels):** animação desenhando cada quadro manualmente, sem interpolação de ossos.

> Leia mais: [Animação](./animacao.md)

---

## Etapa 6 — Exportar

A última etapa gera os arquivos finais.

### Opções de exportação

- **PNG:** quadro atual como imagem com fundo transparente.
- **Sequência:** um PNG por quadro da animação.
- **Spritesheet:** todos os quadros organizados em uma única imagem, com opção de trim automático (remove espaços transparentes ao redor).
- **Godot:** pacote pronto para importar no Godot (esqueleto, animações e atlas).

> Leia mais: [Exportar](./exportar.md) e [Formatos](./formatos.md)

---

## Ordem recomendada (resumo)

```
Arte (1) → Camadas (2) → Partes/pivôs (3) → Esqueleto (4) → Animação (5) → Exportar (6)
```

Sempre volte à etapa anterior se precisar alterar arte ou pivôs: mudar um pivô depois de animar pode desalinhar as chaves já criadas.

---

## Próximos passos

Escolha a etapa que quer aprofundar: [Esqueleto](./esqueleto.md), [Animação](./animacao.md) ou [Exportar](./exportar.md). Para atalhos rápidos, veja [Atalhos](./atalhos.md).
