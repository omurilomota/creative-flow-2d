# Creative Flow 2D

Desenhe, monte o esqueleto e anime seus personagens 2D em um só lugar, e exporte direto para o Godot — sem sair do navegador.

---

## O que é este projeto?

O Creative Flow 2D é uma ferramenta de animação 2D feita para artistas. Você desenha seu personagem, organiza as partes (cabeça, tronco, braços, pernas), coloca os ossos nas articulações, cria a animação quadro a quadro ou com ossos e exporta tudo prontinho para usar no Godot.

Tudo acontece dentro do seu navegador, no seu computador. Não precisa criar conta, não precisa de internet e nada é enviado para a nuvem. Seus arquivos ficam guardados localmente, só seus.

Foi pensado para ser simples e convidativo, tanto para quem nunca animou nada quanto para desenvolvedores de Godot que querem trazer personagens próprios para seus jogos.

---

## O que você pode fazer

- **Desenhar** direto na tela com pincel, lápis e borracha, ou importar imagens prontas.
- **Organizar camadas** para separar cada parte do personagem (cabeça, corpo, braços, pernas…).
- **Criar ossos** nas articulações e montar o esqueleto do personagem.
- **Animar** movendo os ossos quadro a quadro, com reprodução em tempo real.
- **Exportar** para o Godot como PNG + JSON + GDScript, prontos para colocar no seu jogo.

---

## Como começar

Você só precisa do Node.js instalado (versão 20 ou mais recente) e de um navegador moderno.

```bash
npm install   # instala tudo o que é necessário
npm run dev   # inicia o programa (abra http://localhost:5173 no navegador)
```

Ao abrir, um exemplo de personagem animado já está carregado. Você pode brincar com ele para ver como funciona, ou começar um projeto novo do zero:

1. Clique em **Novo** e defina o tamanho do seu desenho.
2. Use o pincel para desenhar o personagem, ou importe uma imagem como camada.
3. Siga o fluxo passo a passo (veja abaixo) até chegar na exportação.
4. Clique em **Salvar** para guardar seu arquivo `.cflow.json` no computador.

---

## Fluxo em 6 etapas

O programa guia você por um caminho simples. Você pode navegar livremente entre as etapas (teclas `1` a `6`), nada obriga você a seguir ordem rígida.

| Etapa | O que você faz |
|-------|----------------|
| **1. Arte** | Desenha ou importa a arte do personagem. |
| **2. Camadas** | Organiza cada parte em sua própria camada (cabeça, tronco, braços…). |
| **3. Partes** | Marca as camadas como partes e define o ponto de articulação (pivô) de cada uma. |
| **4. Esqueleto** | Cria os ossos nas articulações e vincula cada parte ao seu osso. |
| **5. Animação** | Move os ossos quadro a quadro para criar a animação e reproduz para conferir. |
| **6. Exportar** | Exporta PNG, spritesheet ou o pacote pronto para o Godot. |

---

## Export para Godot

Na etapa **Exportar**, escolha a opção **Godot (zip)**. O programa gera um único arquivo `.zip` contendo três coisas:

- **PNG (spritesheet):** uma imagem com todas as partes do personagem dispostas em grade.
- **JSON:** informações da animação (quadros, posições, FPS, se repete ou não).
- **GDScript:** um script de exemplo já pronto para o Godot 4.x.

### Como usar no Godot

1. Extraia o `.zip` dentro da pasta do seu projeto Godot (por exemplo, em `res://assets/`).
2. Crie um nó `Sprite2D` na sua cena.
3. Anexe o GDScript gerado a esse nó.
4. No inspetor do Godot, ajuste o caminho da textura (`texture_path`) para apontar para o PNG extraído (ex.: `res://assets/seu_personagem_godot_sheet.png`).
5. Rode a cena e veja seu personagem animado, com os quadros, FPS e repetição que você definiu.

O GDScript usa `Sprite2D` com `region_rect`, então ele recorta automaticamente cada quadro da spritesheet usando os dados do JSON — nada complicado de configurar.

---

## Como é a interface

Quando você abre o programa, a maior parte da tela é o seu desenho (o canvas), com uma grade ao fundo para ajudar a posicionar as coisas. Em torno dele ficam:

- Uma **barra de ferramentas** com pincel, borracha, seleção, osso e outras opções, que muda conforme a etapa em que você está.
- Um **painel lateral** com as camadas, ossos e linha do tempo da animação.
- Uma **barra de fluxo** no topo, com as 6 etapas, para você saber onde está e pular para qualquer uma delas.
- Um **tutorial de boas-vindas** na primeira vez, que te guia pelos primeiros passos com dicas na tela.

Tudo está em português, com botões claros e sem termos difíceis.

---

## Por que usar este projeto?

- **100% offline:** funciona sem internet, tudo roda no seu navegador.
- **Sem conta, sem cadastro:** você abre e começa a criar na hora.
- **Local:** seus projetos ficam salvos no seu computador, só você acessa.
- **Simples:** feito para artistas, sem jargão técnico desnecessário.
- **Pronto para o Godot:** exporta PNG, JSON e GDScript que funcionam direto no Godot 4.x.
- **Leve:** não precisa instalar programas pesados, só abrir no navegador.

---

## Instalação rápida

```bash
npm install && npm run dev
```

Depois é só abrir `http://localhost:5173` no navegador e começar a criar.

---

## Licença

Este projeto está sob a licença [MIT](LICENSE).
