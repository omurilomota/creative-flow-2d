# Primeiros passos

Este guia leva você do zero ao primeiro personagem animado no Creative Flow 2D. Siga a ordem das etapas; nenhuma exige conhecimento prévio de animação ou programação.

> **Tempo estimado:** 10–15 minutos para a primeira animação simples.

---

## Etapa 1 — Criar um documento novo

1. Abra o editor no navegador.
2. Clique em **Novo** no cabeçalho (ou use `Ctrl+N`).
3. Dê um nome ao documento (ex.: "Meu mascote") e escolha as dimensões (ex.: 640 × 640 px).
4. Clique em **Criar documento**.

O documento começa com uma camada vazia, 24 quadros a 12 fps e loop ativado. Tudo isso pode ser alterado depois sem perder a arte.

> **Dica:** salve com `Ctrl+S` sempre que avançar bastante. O projeto fica em um arquivo `.cflow.json` no seu computador.

---

## Etapa 2 — Desenhar a primeira parte

1. Selecione a ferramenta **Pincel** (`B`) ou **Lápis** (`L`).
2. Escolha uma cor e o tamanho do traço.
3. Desenhe a primeira parte do personagem na tela (ex.: a cabeça ou o tronco).
4. Use a **Borracha** (`E`) para apagar traços indesejados.
5. Aperte `F` para **Ajustar à tela** e ver todo o desenho.

Cada traço fica registrado na camada ativa. No início há apenas uma camada; você vai separar as partes em camadas próprias na próxima etapa.

---

## Etapa 3 — Separar cada membro em sua própria camada

Um dos segredos da animação cut-out é não desenhar o personagem inteiro em uma única camada.

1. Selecione a ferramenta **Seleção** (`S`).
2. Selecione o traço que deseja separar (ex.: o braço direito).
3. Use o comando **Separar em nova camada** (painel de camadas ou menu de contexto).
4. Repita para cada membro: cabeça, tronco, braço esquerdo, braço direito, perna esquerda, perna direita.

No painel **Camadas**, você pode:
- Renomear cada camada (ex.: "Braço Direito").
- Arrastar camadas para mudar a ordem de empilhamento (o que fica por cima desenha sobre o que fica por baixo).
- Ocultar/mostrar camadas com o ícone de olho.
- Bloquear camadas para não editar acidentalmente.

---

## Etapa 4 — Definir o pivô de cada parte

O pivô é o ponto em torno do qual uma parte gira. Sem pivô, as partes giram em torno do centro, o que raramente é o que você quer (ex.: o braço deve girar em torno do ombro, não do centro do braço).

1. Ative o modo **Repouso** (a pose de descanso do personagem).
2. Selecione a ferramenta **Pivô** (`J`).
3. Clique no ponto onde cada parte deve girar:
   - Cabeça → topo do pescoço.
   - Braço → ombro.
   - Antebraço → cotovelo.
   - Mão → pulso.
   - Perna → quadril.
   - Pé → tornozelo.
4. Um pequeno marcador indica o pivô definido.

Defina o pivô de **todas** as partes antes de criar ossos.

---

## Etapa 5 — Criar o esqueleto (ossos)

1. Continue no modo **Repouso**.
2. Selecione a ferramenta **Ossos** (`K`).
3. Clique no pivô de uma parte e arraste até o pivô da parte conectada para criar um osso (ex.: ombro → cotovelo → pulso).
4. Os ossos formam uma hierarquia: o osso pai move os filhos.
5. Vincule cada camada ao osso correspondente (no painel de camadas ou esqueleto).

A pose de repouso é a pose "padrão" do personagem. Animações são feitas a partir dela.

> Leia mais: [Esqueleto](./esqueleto.md)

---

## Etapa 6 — Animar quadro a quadro

1. Mude para o modo **Animação**.
2. No painel **Linha do tempo**, posicione-se no quadro 1.
3. Mova os ossos para criar a primeira pose; uma **chave** é criada automaticamente naquele quadro.
4. Avance para outro quadro (ex.: quadro 12) e mova os ossos para a próxima pose; outra chave é criada.
5. O editor interpola o movimento entre as duas chaves (linear no MVP).
6. Aperte `Espaço` para reproduzir / pausar e veja a animação.
7. Use `←` e `→` para navegar quadro a quadro.

> Leia mais: [Animação](./animacao.md)

---

## Etapa 7 — Exportar

Quando a animação estiver pronta:

1. Abra o menu **Exportar**.
2. Escolha o formato: PNG (quadro atual), sequência de imagens, spritesheet ou exportação para Godot.
3. Ajuste as opções (tamanho, trim automático, fundo transparente).
4. Clique em Exportar e salve os arquivos.

> Leia mais: [Exportar](./exportar.md)

---

## Checklist do primeiro personagem

- [ ] Documento criado com nome e dimensões.
- [ ] Todas as partes desenhadas.
- [ ] Cada parte em sua própria camada, nomeada.
- [ ] Pivô definido em cada parte.
- [ ] Ossos criados e hierarquia montada (modo Repouso).
- [ ] Animação com pelo menos duas poses (modo Animação).
- [ ] Reprodução verificada (`Espaço`).
- [ ] Exportação gerada.

---

## Próximos passos

Entendeu o fluxo? Vá para o [Fluxo completo](./fluxo-completo.md) para aprofundar cada etapa, ou consulte [Atalhos](./atalhos.md) para trabalhar mais rápido.
