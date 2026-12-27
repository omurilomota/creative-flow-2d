# Formatos de arquivo

Este documento explica os formatos usados pelo Creative Flow 2D: `.cflow.json`, `.cflow.zip`, templates e salvar como.

---

## .cflow.json — formato principal

O arquivo `.cflow.json` é o formato nativo do projeto. É um **JSON de texto**, legível e fácil de versionar em Git ou compartilhar por e-mail/nuvem.

### O que ele contém

- Nome e dimensões do documento.
- Lista de camadas (nome, ordem, visibilidade, bloqueio).
- Arte de cada parte (caminhos de desenho ou referência a imagens importadas).
- Pivôs de cada parte.
- Esqueleto (ossos, hierarquia, pai de cada osso).
- Vinculação camada → osso.
- Animação (chaves por quadro, transformações de cada osso).
- Configurações (FPS, total de quadros, loop, etc.).

### Vantagens

- Texto simples: pode ser editado à mão, se necessário.
- Leve: não embute imagens (apenas referências, quando aplicável).
- Ideal para versionamento e backup.

### Limitação

Não embute imagens importadas diretamente; se o projeto usa PNGs importados, eles ficam como referência. Para empacotar tudo em um arquivo só, use `.cflow.zip`.

---

## .cflow.zip — projeto empacotado

O `.cflow.zip` é um arquivo ZIP que contém:

- O arquivo `.cflow.json` com todos os dados do projeto.
- As imagens importadas usadas no projeto (embutidas dentro do ZIP).

### Quando usar

- Para enviar o projeto completo para outra pessoa (inclui as imagens).
- Para backup que não depende de arquivos externos.
- Para arquivar um projeto terminado.

O ZIP é auto-contido: ao abri-lo em outro computador, o editor reconstrói o projeto com todas as imagens.

---

## Salvar

O botão **Salvar** (ou `Ctrl+S`) grava o projeto como `.cflow.json` no seu computador, usando o nome
do documento. O navegador pede o local do download; não há gravação silenciosa no disco.

- O nome do arquivo é normalizado (sem acentos e espaços → `_`, minúsculas).
- O projeto fica armazenado localmente; não há salvamento automático na nuvem.
- Além do arquivo, o editor mantém um **autossave** no `localStorage` (chave `cflow_autosave`),
  usado para restaurar o trabalho ao reabrir a aba.

## Salvar como

O botão **Salvar como** (`Ctrl+Shift+S`) abre um diálogo com:

- **Nome do arquivo** — o nome digitado também passa a ser o nome do documento (o próximo `Ctrl+S`
  usa esse nome). Extensões digitadas (`.json`, `.cflow.json`, `.zip`, `.cflow.zip`) são removidas
  para não duplicar.
- **Formato** — `.cflow.json` (legível, rasters em dataURL) ou `.cflow.zip` (compactado, PNGs
  binários). A prévia mostra exatamente o nome final do arquivo.

> **Dica:** use `.cflow.zip` para projetos com muita arte importada e `.cflow.json` quando quiser
> versionar o arquivo no Git.

---

## Templates

Templates são documentos pré-configurados para acelerar o início de novos projetos. Ao criar um novo documento, você pode escolher um template em vez de começar em branco.

### Templates disponíveis (MVP)

| Template | Descrição |
|----------|-----------|
| Branco | Camada vazia, dimensões e FPS padrão. |
| Personagem | Documento com camadas iniciais para um personagem (cabeça, tronco, membros). |
| Personagem rigado | Personagem com esqueleto e pivôs já montados, pronto para animar. |
| Partes para montar | Peças soltas para você montar e rigar do zero. |

Após criar o documento a partir de um template, tudo pode ser editado: camadas, ossos, animação, dimensões, etc.

---

## Resumo: qual formato escolher?

| Situação | Formato recomendado |
|----------|---------------------|
| Trabalhar no projeto e versionar | `.cflow.json` |
| Enviar o projeto completo para alguém | `.cflow.zip` |
| Backup que inclui todas as imagens | `.cflow.zip` |
| Começar um novo projeto rápido | Template (Branco / Personagem / etc.) |

---

## Próximos passos

Para problemas comuns ao salvar/abrir arquivos, veja o [FAQ](./faq.md). Para entender o fluxo de criação, leia [Primeiros passos](./primeiros-passos.md).
