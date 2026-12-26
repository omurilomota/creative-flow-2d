# Esqueleto

O esqueleto é o conjunto de ossos que dá movimento às partes do personagem. Este documento explica como criar ossos, posicionar pivôs, montar a hierarquia, reparentalizar e vincular camadas aos ossos.

> Pré-requisito: leia primeiro [Primeiros passos](./primeiros-passos.md) e [Fluxo completo](./fluxo-completo.md) para entender onde o esqueleto se encaixa (etapa 4).

---

## Modo Repouso vs Modo Animação

O editor tem dois modos principais, controlados no painel de etapas:

- **Repouso (etapa 4):** é onde você constrói o esqueleto e define a pose de descanso ("T-pose" ou pose padrão). Nesta fase você cria ossos, pivôs e vincula camadas. Alterações aqui afetam toda a animação.
- **Animação (etapa 5):** é onde você cria poses por quadro movendo os ossos a partir da pose de repouso.

Sempre construa e ajuste o esqueleto no **modo Repouso** antes de animar.

---

## 1. Definir os pivôs

Antes de criar ossos, cada parte precisa de um pivô bem colocado.

1. Ative o modo **Repouso**.
2. Selecione a ferramenta **Pivô** (`J`).
3. Clique no ponto de rotação de cada parte:
   - Cabeça → topo do pescoço.
   - Braço → ombro.
   - Antebraço → cotovelo.
   - Mão → pulso.
   - Tronco → centro do corpo (ou quadril).
   - Coxa → quadril.
   - Perna → joelho.
   - Pé → tornozelo.
4. Um marcador indica o pivô. Você pode reposicioná-lo clicando em outro ponto.

Pivôs mal colocados fazem as partes girarem em torno do ponto errado (ex.: o braço girando em torno do centro do braço em vez do ombro).

---

## 2. Criar ossos

1. No modo **Repouso**, selecione a ferramenta **Ossos** (`K`).
2. Clique no pivô da parte pai (ex.: ombro) e arraste até o pivô da parte filha (ex.: cotovelo).
3. Um osso é criado entre os dois pontos.
4. Repita para toda a cadeia: ombro → cotovelo → pulso; quadril → joelho → tornozelo; pescoço → cabeça.

Cada osso conecta dois pivôs. O osso pai controla o movimento do osso filho.

---

## 3. Hierarquia dos ossos

Os ossos formam uma **árvore (hierarquia)**:

- O **osso raiz** (ex.: tronco) não tem pai; mover move o personagem inteiro.
- Ossos **filhos** se movem junto com o pai (ex.: mover o braço move o antebraço e a mão).
- Essa herança é o que torna o rigging eficiente: você não precisa animar cada parte individualmente.

### Visualização da hierarquia

```
Tronco (raiz)
├── Cabeça
├── Braço Direito
│   ├── Antebraço Direito
│   │   └── Mão Direita
└── Braço Esquerdo
    ├── Antebraço Esquerdo
    │   └── Mão Esquerda
├── Coxa Direita
│   ├── Perna Direita
│   │   └── Pé Direito
└── Coxa Esquerda
    ├── Perna Esquerda
    │   └── Pé Esquerdo
```

---

## 4. Vincular camadas aos ossos

Cada camada de arte deve estar vinculada a um osso para se mover com ele.

1. No painel **Camadas** (ou painel de esqueleto), selecione uma camada.
2. Escolha o osso ao qual essa camada está vinculada.
3. A partir de então, mover o osso move a camada vinculada, respeitando o pivô.

Uma camada é vinculada a um único osso (limitação do MVP: um osso por camada).

---

## 5. Reparentalizar

Reparentalizar é mudar o pai de um osso ou de uma camada vinculada.

### Reparentalizar um osso

1. Selecione o osso cujo pai você quer mudar.
2. Escolha o novo osso pai (ou "nenhum" para torná-lo raiz).
3. A hierarquia é atualizada e o osso (e seus filhos) passa a se mover com o novo pai.

### Reparentalizar uma camada

1. Selecione a camada no painel de camadas.
2. Mude o osso vinculado.

Reparentalizar é útil para ajustes de rigging sem precisar recriar ossos do zero.

---

## 6. Dicas e cuidados

| Cuidado | Por quê |
|---------|---------|
| Defina todos os pivôs **antes** de criar ossos | Pivôs alterados depois podem desalinhar os ossos criados. |
| Construa o esqueleto em **Repouso** | Alterar a pose de repouso depois de animar desalinha as chaves. |
| Use nomes claros em camadas e ossos | Facilita encontrar o osso certo ao vincular. |
| Um osso por camada (MVP) | Não tente vincular uma camada a múltiplos ossos; não é suportado. |
| Teste a hierarquia movendo a raiz | Se mover o tronco deve mover todo o personagem, a hierarquia está correta. |

---

## Próximos passos

Com o esqueleto pronto, vá para [Animação](./animacao.md) para criar poses e mover os ossos quadro a quadro.
