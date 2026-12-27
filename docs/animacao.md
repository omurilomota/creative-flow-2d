# Animação

Este documento explica como animar no Creative Flow 2D: chaves, quadros, clipes de ação, easing, onion skin e quadro-a-quadro (cels). É a etapa 5 do fluxo (`5` no teclado).

> Pré-requisito: tenha um esqueleto construído no modo Repouso (etapa 4). Leia [Esqueleto](./esqueleto.md) se ainda não montou o rig.

---

## Modo Animação

Mude para o modo **Animação** (etapa 5). Aqui você cria poses movendo os ossos a partir da pose de repouso. O modo Repouso é apenas para construir o rig; o modo Animação é para definir o movimento.

---

## Chaves (keyframes)

Uma **chave** é um quadro onde você define explicitamente a transformação (posição, rotação, escala) de um osso.

### Como criar chaves

1. No painel **Linha do tempo**, posicione-se no quadro desejado.
2. Mova um osso (gire, translade ou escale).
3. Uma chave é criada automaticamente naquele quadro para esse osso.
4. O osso passa a ter um marcador de chave na linha do tempo.

### Navegar entre chaves

- `←` e `→`: quadro anterior / próximo.
- Clique diretamente em um quadro da linha do tempo para saltar para ele.

### Excluir uma chave

Selecione a chave na linha do tempo e use a tecla de exclusão ou o comando do painel para removê-la. O osso volta a seguir a interpolação das chaves vizinhas.

---

## Quadros e FPS

- Um **quadro (frame)** é a unidade mínima de tempo da animação.
- O documento define o **FPS** (quadros por segundo; padrão 12 fps no documento novo).
- A duração total é o número de quadros dividido pelo FPS.
- O **loop** pode ser ativado para que a animação reinicie ao chegar no último quadro.

Altere FPS e total de quadros nas configurações do documento; isso não apaga a arte nem as chaves existentes (pode apenas cortar ou estender o intervalo visível).

---

## Easing (interpolação)

Entre duas chaves, o editor calcula a transformação intermediária dos ossos — isso é a **interpolação**.

- **MVP:** interpolação **linear** entre chaves (movimento em velocidade constante).
- Não há editor de curvas de easing nesta versão.

Para simular aceleração ou desaceleração, adicione mais chaves intermediárias (ex.: uma chave lenta no início e outra rápida no meio) em vez de confiar em curvas.

> Limitação do MVP: sem editor de curvas, sem easing não-linear. Consulte o [FAQ](./faq.md) para o roadmap.

---

## Onion skin (pele de cebola)

O **onion skin** exibe os quadros anterior e seguinte como imagens fantasma sobre o quadro atual, ajudando a manter o movimento suave e consistente.

### Como usar

- Ative o onion skin no painel de animação / linha do tempo.
- Você verá traços sutis dos quadros vizinhos atrás do desenho atual.
- Ajuste a quantidade de quadros visíveis antes e depois, se houver opção.

É especialmente útil para animação de membros com ossos, pois você vê onde o osso estava e para onde vai.

---

## Quadro-a-quadro (cels)

**Quadro-a-quadro** (ou *cels*) é uma técnica onde você desenha cada quadro manualmente, sem depender da interpolação de ossos.

### Quando usar

- Movimentos complexos que ossos rígidos não reproduzem bem (ex.:Expressão facial, deformação, cabelo ao vento).
- Animação tradicional desenhada à mão.

### Como fazer

1. Desative ou não use ossos para aquela parte.
2. Em cada quadro, desenhe a parte na posição desejada (pincel `B` ou lápis `L`).
3. Use onion skin para ver o quadro anterior e manter a continuidade.
4. Reproduza com `Espaço`.

> No MVP, o foco é animação por ossos (cut-out). Quadro-a-quadro é feito desenhando diretamente nos quadros da linha do tempo.

---

## Clipes de ação

Um **clipe** é uma faixa nomeada da linha do tempo (ex.: *Idle*, *Andar*, *Soco direita*). Clipes
**não apagam quadros**: eles apenas marcam trechos da mesma animação para organizar o trabalho e
exportar/revisar uma ação por vez.

- Abra a etapa **Animação** (tecla `5`) e use o painel **Clipes de ação**.
- **Novo clipe** cria um clipe de 8 quadros começando no quadro atual; ajuste a duração depois
  mudando a duração da animação (os clipes são revalidados automaticamente).
- Clique em um clipe para pular ao primeiro quadro dele; as setas do painel percorrem os clipes.
- O clipe que contém o quadro atual fica destacado no painel e na **faixa colorida** da régua da
  linha do tempo (cada ação tem sua cor e um `↻` quando é loop).
- Remover um clipe não toca nas chaves, nos cels nem nos rasters.

### Exemplo: lutador de jogo de luta

O exemplo **Exemplos → Lutador de jogo de luta** traz 72 quadros a 12 fps já fatiados em 8 clipes:

| Clipe | Quadros |
|-------|---------|
| Idle | 0–11 |
| Andar | 12–23 |
| Soco direita | 24–31 |
| Soco esquerda | 32–39 |
| Chute direita | 40–47 |
| Chute esquerda | 48–55 |
| Desviar | 56–63 |
| Golpe corpo a corpo | 64–71 |

Cada ação começa e termina na pose neutra, então dá para posicionar a cabeça de reprodução em
qualquer fronteira e tocar o clipe isolado sem "pulo".

> Os clipes são gravados no documento (`anim.clips`) e passam pela normalização na abertura: nomes
> são aparados, quadros ficam limitados à duração e a lista é ordenada.

---

## Fluxo típico de animação

1. Vá ao quadro 1 (início).
2. Mova os ossos para a **pose inicial**; chave criada.
3. Vá ao quadro do **meio** (ex.: 12); crie a pose intermediária; chave criada.
4. Vá ao **último quadro** (ex.: 24); crie a pose final; chave criada.
5. Aperte `Espaço` para reproduzir.
6. Ajuste: mova chaves, adicione chaves intermediárias, refine poses.
7. Ative onion skin para revisar o movimento.
8. Quando estiver satisfeito, vá para [Exportar](./exportar.md).

---

## Dicas

- Comece com poucas chaves (início, meio, fim) e adicione mais só onde precisar de controle.
- Mantenha o esqueleto fixo em Repouso; não mude pivôs enquanto anima.
- Use `F` (Ajustar à tela) para ver o personagem inteiro enquanto anima.
- Salve frequentemente com `Ctrl+S`.

---

## Próximos passos

Animação pronta? Vá para [Exportar](./exportar.md) para gerar PNG, spritesheet, sequência ou o pacote para Godot. Consulte também [Atalhos](./atalhos.md) para trabalhar mais rápido na linha do tempo.
