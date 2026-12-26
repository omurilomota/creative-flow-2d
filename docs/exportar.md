# Exportar

Este documento explica como exportar sua animação do Creative Flow 2D: PNG, sequência de imagens, spritesheet e exportação para o Godot, além do trim automático. É a etapa 6 do fluxo (`6` no teclado).

> Pré-requisito: tenha uma animação criada (etapa 5). Leia [Animação](./animacao.md) se ainda não animou.

---

## Abrir o painel de exportação

No editor, clique em **Exportar** no cabeçalho (ou pressione `6`). O painel mostra as opções disponíveis:

- PNG (quadro atual)
- Sequência de imagens
- Spritesheet
- Exportar para Godot

---

## PNG (quadro atual)

Exporta o quadro corrente da linha do tempo como uma única imagem.

- Fundo sempre **transparente** (o documento não tem fundo sólido).
- Útil para pré-visualizar uma pose ou usar como sprite estático.
- Formato: PNG.

---

## Sequência de imagens

Exporta um arquivo PNG por quadro da animação.

- Um arquivo por quadro (ex.: `frame_0001.png`, `frame_0002.png`, …).
- Ideal para importar em engines que leem sequências de frames ou para editar em vídeo.
- Cada quadro tem fundo transparente.
- Você escolhe o intervalo de quadros (início e fim) a exportar.

---

## Spritesheet

Organiza todos os quadros da animação em **uma única imagem**, lado a lado ou em grade.

### Trim automático

O **trim automático** remove as áreas transparentes ao redor de cada quadro antes de montar a spritesheet.

- Vantagem: os quadros ocupam menos espaço e ficam alinhados pelo conteúdo, não por um tamanho fixo.
- Resultado: um atlas mais compacto e eficiente.
- Desativar o trim mantém todos os quadros com o mesmo tamanho (útil se o alvo exige grid fixo).

### Opções da spritesheet

- Com ou sem trim automático.
- Dimensão da folha (largura × altura) ou cálculo automático com base nos quadros.
- Fundo transparente.

---

## Exportar para Godot

Gera um pacote pronto para importar no [Godot Engine](https://godotengine.org/).

### O que o pacote contém

- Esqueleto (hierarquia de ossos).
- Animações (chaves por quadro).
- Atlas de sprites (spritesheet com trim).
- Dados de vinculação camada → osso.

### Como usar no Godot

1. Exporte o pacote Godot do editor.
2. Importe os arquivos no projeto Godot.
3. Crie um `AnimatedSprite2D` ou `AnimationPlayer` usando o atlas e os dados de animação.
4. Aplique o esqueleto aos nós correspondentes.

> O formato de exportação e a integração com Godot seguem o plano do MVP. Consulte o [FAQ](./faq.md) para detalhes de versão e limitações.

---

## Configurações comuns de exportação

| Opção | Descrição |
|-------|-----------|
| Intervalo de quadros | Início e fim da animação a exportar |
| FPS | Quadros por segundo (herdado do documento) |
| Tamanho | Largura × altura da exportação |
| Trim automático | Remove transparência ao redor dos quadros (spritesheet) |
| Fundo | Sempre transparente no Creative Flow 2D |

---

## Boas práticas

- Exporte com **trim automático** para spritesheets (mais leve e compacto).
- Use **sequência** se precisar de controle total sobre cada quadro fora do editor.
- Use **PNG** para pré-visualizar poses individuais.
- Use **Godot** para integrar direto em um jogo.
- Salve o projeto `.cflow.json` antes de exportar, para não perder o trabalho.

---

## Próximos passos

Para entender como os arquivos são salvos (.cflow.json, .cflow.zip, templates), leia [Formatos](./formatos.md). Para tirar dúvidas sobre exportação, veja o [FAQ](./faq.md).
