# TESTANDO_GODOT.md — Fluxo end-to-end Creative Flow 2D → Godot 4.x

**Projeto:** `C:\Users\muril\Documentos\2d-creative-flow-mvp` (Creative Flow 2D)  
**Branch/commit:** `master` / `fce8ca9`  
**Alvo:** Godot 4.x  
**Data:** 26/12/2026  
**Status:** roteiro de teste (Godot 4.x NÃO instalado nesta máquina — só o passo 1 pode ser executado hoje)

---

## 0. Ambiente e pré-requisitos

| Item | Valor |
|------|-------|
| App | `http://localhost:8080/` (servidor Vite já rodando) |
| Comando para (re)iniciar | `npm run dev` (ou `npm run preview` para servir o `dist/`) |
| Godot 4.x | **Não instalado** (só há config em `AppData\Roaming\Godot`, sem binário `godot.exe`) |
| Export Godot | Implementado: `src/store/store.ts` → `exportGodotZip()` + `buildGodotScript()` |
| Arquivos gerados no ZIP | `<base>_godot_sheet.png`, `<base>_godot.json`, `<base>_godot.gd` |
| Formato do JSON | `creativeflow2d-spritesheet` v1 (image, sheet, frame, animation, frames com x/y/w/h) |
| GDScript gerado | `Sprite2D` + animação de `region` (Rect2) com `fps` e `loop` — compatível com Godot 4.x |
| Nó esperado pelo script | Filho chamado exatamente `Sprite2D` (tipo `Sprite2D`) dentro de um `Node2D` raiz |

> `<base>` = `sanitizeBaseName(doc.name)`, ou seja, o nome do documento (ex: `lutador`, `hero`, `fighter`).

---

## 1. No Creative Flow 2D (navegador, porta 8080)

### 1.a Abrir o app

1. Abrir o navegador em `http://localhost:8080/`.
2. **Print esperado (texto):** carrega o editor do Creative Flow 2D com a FlowRail (desenho → esqueleto → animação → exportação), canvas central, painéis de camadas/linha do tempo e toolbar superior. Sem erros no console do navegador.

### 1.b Carregar o demo de jogo de luta (se disponível) ou criar um documento novo

**Opção A — demo de luta (se existir no app):**
1. No painel inicial / menu de arquivo, escolher "Carregar demo" → demo de jogo de luta (personagem rigado: head, torso, braços, pernas).
2. **Print esperado (texto):** canvas exibe o personagem desmembrado em partes; outliner mostra as camadas/partes.

**Opção B — criar documento novo:**
1. Clicar em "Novo documento" (ou equivalente no painel de arquivo/projeto).
2. Definir `doc.name`, ex: `lutador` (esse nome vira `<base>` nos arquivos exportados).
3. **Print esperado (texto):** canvas em branco com grade; documento nomeado `lutador`.

### 1.c Montar as partes, definir pivôs, criar ossos

1. Importar/desenhar as partes do personagem (sprites de cabeça, tronco, braços, pernas).
2. Para cada parte, definir o ponto de pivô (âncora) — ex: ombro para braços, quadril para pernas.
3. Criar ossos (rig) e associar cada parte ao osso correspondente.
4. **Print esperado (texto):** outliner/linha do tempo lista partes e ossos; os pivôs aparecem como marcadores no canvas; ao mover um osso, as partes vinculadas se movem junto.

### 1.d Animar (idle, soco, chute) — gravar chaves

1. Ir para a etapa "Animação" da FlowRail.
2. Criar as animações: `idle`, `soco`, `chute`.
3. Para cada animação, gravar chaves de transformação (posição/rotação/escala das partes/ossos) ao longo dos quadros.
4. Definir `fps` da animação (ex: 12) e `loop` (ligado para `idle`; desligado para `soco`/`chute`, se desejar).
5. Reproduzir no preview do app para confirmar.
6. **Print esperado (texto):** linha do tempo mostra chaves (marcadores) em cada animação; o preview do canvas reproduz o movimento no FPS configurado.

### 1.e Ir para a etapa Exportar → Godot (zip)

1. Na FlowRail, ir para a etapa **Exportar**.
2. No seletor de formato (`kind`), escolher **Godot (zip)**.
3. (Opcional) Ajustar Escala (0,5× / 1× / 2×) e, se aplicável, Colunas/Espaço da grade.
4. Clicar no botão **Exportar para Godot (.zip)** (chama `exportGodotZip()`).
5. **Print esperado (texto):** toast de confirmação: `Pacote Godot exportado: <base>_godot_sheet.png, <base>_godot.json e <base>_godot.gd em .zip.`

### 1.f Baixar o `.zip`

1. O navegador faz o download de `<base>_godot.zip` (ex: `lutador_godot.zip`).
2. Abrir o ZIP e confirmar que contém exatamente 3 arquivos:
   - `<base>_godot_sheet.png` — spritesheet com todas as partes dispostas em grade.
   - `<base>_godot.json` — meta `creativeflow2d-spritesheet` v1.
   - `<base>_godot.gd` — GDScript de exemplo (Sprite2D + `region`).

**Conteúdo esperado do `<base>_godot.json` (exemplo em texto):**

```json
{
  "format": "creativeflow2d-spritesheet",
  "version": 1,
  "image": "<base>_godot_sheet.png",
  "sheet": { "width": 512, "height": 512, "columns": 4, "rows": 4, "padding": 2 },
  "frame": { "width": 128, "height": 128 },
  "animation": { "fps": 12, "frames": 8, "loop": true },
  "frames": [
    { "index": 0, "x": 0, "y": 0, "w": 128, "h": 128 },
    { "index": 1, "x": 128, "y": 0, "w": 128, "h": 128 },
    ...
  ]
}
```

**Conteúdo esperado do `<base>_godot.gd` (exemplo em texto, gerado por `buildGodotScript`):**

```gdscript
extends Node2D

@export var texture_path: String = "res://<base>_godot_sheet.png"
@export var fps: float = 12
@export var loop: bool = true

@onready var sprite := $Sprite2D

var frames_data: Array[Rect2] = [
    Rect2(0, 0, 128, 128),
    Rect2(128, 0, 128, 128),
    ...
]
var current: int = 0
var timer: float = 0.0
var playing: bool = true

func _ready() -> void:
    var texture := load(texture_path)
    sprite.texture = texture
    sprite.region_enabled = true
    if frames_data.size() > 0 and playing:
        _apply_frame()

func _process(delta: float) -> void:
    if frames_data.is_empty() or not playing: return
    timer += delta
    var frame_time := 1.0 / fps
    while timer >= frame_time:
        timer -= frame_time
        current += 1
        if current >= frames_data.size():
            if loop:
                current = 0
            else:
                current = frames_data.size() - 1
                playing = false
                break
        _apply_frame()

func _apply_frame() -> void:
    if frames_data.is_empty(): return
    sprite.region = frames_data[current]
```

> Nota: o valor padrão de `texture_path` aponta para `res://<base>_godot_sheet.png` (raiz do projeto). Como vamos extrair em `res://assets/`, será preciso redefinir no inspector do Godot (passo 2.e).

Fim da Parte 1. O restante só pode ser feito quando o Godot 4.x estiver instalado.

---

## 2. No Godot 4.x (quando instalado)

### 2.a Criar projeto vazio

1. Abrir o Godot 4.x → **Project Manager** → **New Project**.
2. Caminho do projeto, ex: `C:\Users\muril\AppData\Local\Temp\opencode\godot-test-<base>`.
3. Renderer: Vulkan (ou compatível com a máquina).
4. Criar e abrir o projeto.
5. **Print esperado (texto):** editor do Godot abre com a cena padrão (um `Node2D` raiz chamado `Node2D` na SceneTree).

### 2.b Extrair o ZIP em `res://assets/`

1. No explorador de arquivos, criar a pasta `assets/` dentro do projeto Godot (ao lado de `res://`).
2. Extrair o conteúdo de `<base>_godot.zip` para `res://assets/`.
3. No Godot, clicar em **Importar** (ou reimportar) para que o PNG e o JSON apareçam no FileSystem dock.
4. **Print esperado (texto):** FileSystem dock mostra `assets/<base>_godot_sheet.png` (ícone de textura), `assets/<base>_godot.json` (arquivo de texto) e `assets/<base>_godot.gd` (script GDScript).

### 2.c Criar cena: Node2D raiz + filho Sprite2D (nome exato `Sprite2D`)

1. **Scene** → **New Scene** → raiz: **Node2D**.
2. Salvar a cena, ex: `<base>.tscn` (ou `Main.tscn`).
3. No nó raiz (`Node2D`), adicionar filho: **Sprite2D**.
4. Renomear o filho para exatamente `Sprite2D` (case-sensitive; o script faz `$Sprite2D`).
5. No nó raiz (`Node2D`), anexar o script: clicar no nó → **Attach Script** → escolher `res://assets/<base>_godot.gd`.
6. **Print esperado (texto):** SceneTree mostra:
   ```
   Node2D (raiz, com <base>_godot.gd anexado)
   └─ Sprite2D (filho, tipo Sprite2D)
   ```

### 2.d Anexar o GDScript gerado ao raiz

Já feito no passo 2.c (Attach Script). Confirmar no Inspector que o nó raiz tem o script `<base>_godot.gd` atribuído.

### 2.e Ajustar `texture_path` no inspector para `res://assets/<base>_godot_sheet.png`

1. Selecionar o nó raiz (`Node2D`) no SceneTree.
2. No **Inspector**, na seção do script, encontrar a variável exportada `texture_path`.
3. Alterar de `res://<base>_godot_sheet.png` para `res://assets/<base>_godot_sheet.png`.
4. (Opcional) Confirmar `fps` (ex: 12) e `loop` (true/false conforme a animação).
5. **Print esperado (texto):** Inspector mostra `texture_path = res://assets/<base>_godot_sheet.png`, `fps = 12`, `loop = true` (ou false).

### 2.f Rodar a cena e verificar

1. Selecionar a cena principal (ex: `Main.tscn`) e pressionar **F6** (Play Current Scene) ou ▶ Play no canto superior direito.
2. **Print esperado (texto):** janela do jogo abre e exibe o Sprite2D animando sobre a spritesheet; o Output do Godot fica limpo (sem erros de script).
3. Observar: os frames trocam no FPS definido; a animação faz loop (ou para no último quadro se `loop=false`); o personagem não "pula" entre quadros (offset/pivot correto).

---

## 3. O que verificar (checklist)

| # | Critério | Resultado esperado | Status |
|---|----------|-------------------|--------|
| 3.1 | Animação roda sem erro de script | Output do Godot limpo; sem "invalid index", "Nonexistent function", etc. | ☐ |
| 3.2 | Retângulos de frame cortam corretamente cada parte | Cada quadro da spritesheet mostra exatamente a parte correspondente (cabeça, tronco, braço…), sem vazamento de vizinhos | ☐ |
| 3.3 | FPS está correto | A velocidade da animação bate com o `fps` definido no JSON/inspector | ☐ |
| 3.4 | Loop funciona (ou não, conforme configurado) | `loop=true`: repete indefinidamente; `loop=false`: reproduz uma vez e fica no último quadro | ☐ |
| 3.5 | Personagem não "pula" entre quadros | Pivot/offset mantido; partes não se deslocam sozinhas entre frames | ☐ |

Se todos os itens estiverem marcados, o fluxo end-to-end está validado.

---

## 4. Solução de problemas comuns (baseado na análise estática)

Estes problemas já foram corrigidos no GDScript gerado (`buildGodotScript`), mas constam aqui para referência caso o script seja regerido ou ajustado manualmente.

| Problema | Causa | Correção já aplicada no `buildGodotScript` |
|----------|-------|--------------------------------------------|
| `SpriteFrames.add_frame` não aceita `Rect2` no Godot 4 | `add_frame(anim, texture, duration, at_position)` não recebe `Rect2` | O script não usa `SpriteFrames`; usa `Sprite2D` + animação da propriedade `region` (`Rect2`) |
| `sprite.fps` não existe | `AnimatedSprite2D` não tem propriedade `fps` | FPS controlado via `_process` com timer (`1.0 / fps`) |
| `sprite.autoplay` é `String`, não `bool` | `autoplay` do `AnimatedSprite2D` é nome da animação | Não se aplica (usa `Sprite2D`, sem `autoplay`) |
| Animação não-looping não roda | `play()` só chamado quando `loop=true` | O `_process` avança os frames enquanto `playing` for verdadeiro; quando `loop=false`, para no último quadro e define `playing = false` |
| Nó esperado não encontrado | Script acessa `$Sprite2D` | Criar filho chamado exatamente `Sprite2D` dentro do `Node2D` raiz |

**Se o script não rodar:** conferir que o nó filho se chama exatamente `Sprite2D` (case-sensitive), que `texture_path` aponta para o caminho real do PNG em `res://assets/`, e que o FPS é maior que zero.

---

## 5. Próximos passos se quiser automatizar

1. Instalar Godot 4.x (4.2+/4.3) e colocar o `godot.exe` no PATH (ou apontar para o binário).
2. Criar um projeto de teste vazio no Godot.
3. Rodar o export do Creative Flow 2D (`http://localhost:8080/`, etapa Exportar → Godot (zip)) e baixar `<base>_godot.zip`.
4. Extrair o ZIP em `res://assets/` do projeto Godot.
5. Reproduzir os passos 2.c–2.f e capturar o Output do Godot + a viewport.
6. (Opcional) Escrever um teste de smoke com Playwright que clica em "Exportar para Godot (.zip)" e valida o ZIP baixado (3 arquivos, JSON válido).

---

> Nenhum arquivo de código-fonte do projeto foi modificado. Este documento descreve apenas o procedimento de teste.
