# Introdução — Creative Flow 2D

Creative Flow 2D é um editor de animação 2D baseado em ossos (cut-out / rigging) que roda diretamente no navegador. Ele reúne desenho, organização de camadas, rigging com esqueleto, animação por quadros-chave e exportação em um único documento, sem necessidade de instalação nem cadastro.

Este site é a documentação completa do editor, separada da interface de edição. Use a barra lateral (ou os links no rodapé de cada página) para navegar entre os tópicos.

---

## O que é o Creative Flow 2D

É uma ferramenta para criar animações 2D no estilo "cut-out": você desenha as partes de um personagem (cabeça, braços, pernas, tronco), organiza cada uma em sua própria camada, constrói um esqueleto de ossos sobre essas partes e anima movendo os ossos quadro a quadro. O resultado pode ser exportado como imagens, sequência de frames, spritesheet ou para motores de jogos como o Godot.

O editor é uma aplicação React 19 + Vite + Tailwind que executa localmente no seu navegador. Os projetos são salvos em arquivos `.cflow.json` (ou `.cflow.zip` para projetos com imagens embutidas), podendo ser armazenados no computador ou na nuvem por você.

---

## Para quem é

| Perfil | Como se beneficia |
|--------|-------------------|
| **Artistas independentes e ilustradores** | Anima ilustrações estáticas sem precisar aprender um pacote complexo. |
| **Desenvolvedores de jogos** | Cria sprites e rigs para exportar direto para Godot ou outras engines. |
| **Estudantes de animação** | Aprende os fundamentos de rigging, pivôs e animação por quadros-chave de forma visual. |
| **Hobbyists e criadores de conteúdo** | Produz mascotes e animações curtas rapidamente, direto no navegador. |

Não é necessário saber programar nem instalar software: basta abrir o site e começar a desenhar.

---

## Diferenciais vs concorrência

| Recurso | Creative Flow 2D | Ferramentas concorrentes típicas |
|---------|------------------|----------------------------------|
| **Execução no navegador** | Sim, nada para instalar | Geralmente exigem instalação (desktop) |
| **Projeto em arquivo único (`.cflow.json`)** | Sim, fácil de versionar e compartilhar | Muitas vezes formato binário proprietário |
| **Desenho + rigging + animação integrados** | Tudo no mesmo documento | Geralmente exigem ferramentas separadas |
| **Exportação para Godot** | Sim, planejada/nativa | Limitada ou ausente |
| **Leve e rápido em conexões lentas** | Build com `.js` e `.css` separados (cache granular) | Pacotes grandes e monolíticos |
| **Gratuito e sem cadastro** | Sim | Muitas vezes assinatura ou conta obrigatória |

---

## Fluxo de trabalho em 6 etapas

Toda animação no Creative Flow 2D segue o mesmo roteiro:

1. **Arte** — Desenhe ou importe as partes do personagem.
2. **Camadas** — Organize cada parte em sua própria camada e defina a ordem de empilhamento.
3. **Partes** — Separe membros (braço, mão, perna) e defina o pivô de cada um.
4. **Esqueleto** — Crie ossos nos pivôs, estabeleça a hierarquia e vincule camadas aos ossos.
5. **Animação** — Crie poses por quadro, ajuste o easing e visualize com onion skin.
6. **Exportar** — Exporte como PNG, sequência, spritesheet ou para o Godot.

Cada etapa é explicada em detalhe nas páginas seguintes desta documentação.

---

## Como acessar a documentação

Dentro do editor, clique no botão **Documentação** no cabeçalho superior. A documentação abre em uma nova aba do navegador, começando por esta página de introdução. Você também pode acessar diretamente qualquer arquivo pelo caminho `/docs/<nome>.md` (por exemplo, `/docs/primeiros-passos.md`).

---

## Próximos passos

Comece pelo [Primeiros passos](./primeiros-passos.md) para criar seu primeiro personagem animado do zero, ou vá direto para o [Fluxo completo](./fluxo-completo.md) se já conhece o conceito e quer entender cada etapa.
