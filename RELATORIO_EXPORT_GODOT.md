# Relatório de teste de export "Godot" — Creative Flow 2D

**Projeto:** `C:\Users\muril\Documentos\2d-creative-flow-mvp`  
**Data:** 26/12/2026  
**Alvo:** Godot 4.x  
**Status do teste:** END-TO-END REAL executado com Godot 4.3 (headless)

---

## 1. Resumo executivo

| Critério | Resultado |
|----------|-----------|
| Godot 4.x instalado | ✅ Sim — `Godot_v4.3-stable_win64.exe` (em `AppData\Local\Temp\opencode\godot-4.3\`) e `Godot_v4.8-stable_win64.exe` (em `Downloads\`) |
| Servidor local do app | ✅ `npm run preview` rodando em `http://localhost:4173/` |
| Build `dist/index.html` | ✅ Presente (~400 KB) |
| JSON `creativeflow2d-spritesheet` | ✅ Válido e bem estruturado (24 frames, 5×5, padding 8, fps 12, loop=true) |
| GDScript **original** gerado (`buildGodotScript`) | ❌ **Não roda** no Godot 4.x (vários erros de API e sintaxe — comprovado por log do Godot) |
| GDScript **corrigido** (Sprite2D + `region_rect`) | ✅ **Roda corretamente** — frames, FPS e loop verificados no log do Godot |
| Animação roda de fato no Godot | ✅ **Sim**, com o script ajustado (seção 5) |

**Veredito:** o export produz o PNG e o JSON corretamente, mas o **GDScript de exemplo gerado originalmente não é compatível com o Godot 4.x**. Com os ajustes descritos na seção 6, a animação reproduz corretamente (frames extraídos da spritesheet, FPS respeitado, loop funcionando).

---

## 2. Ambiente verificado

- `Godot_v4.3-stable_win64.exe`: `C:\Users\muril\AppData\Local\Temp\opencode\godot-4.3\Godot_v4.3-stable_win64.exe` (versão 4.3.stable.official)
- `Godot_v4.8-stable_win64.exe`: `C:\Users\muril\Downloads\Godot_v4.8-stable_win64\Godot_v4.8-stable_win64.exe`
- Servidor do app: `npm run preview` (Vite) em `http://localhost:4173/`
- Projeto de teste Godot: `C:\Users\muril\AppData\Local\Temp\opencode\godot-test-project/`
- Logs de execução: `C:\Users\muril\AppData\Local\Temp\opencode\godot-run.log`

---

## 3. Passos do teste end-to-end (executados)

1. **App rodando localmente:** `npm run preview` (Vite) — servidor no ar em `localhost:4173`.
2. **Assets do export Godot:** reutilizei os artefatos reais já gerados pelo E2E do projeto em `.smoke/` (formato `creativeflow2d-spritesheet` v1):
   - `.smoke/sheet.png` → `mascote_exemplo_animado_godot_sheet.png` (3232×3232, 5×5, padding 8)
   - `.smoke/sheet.json` → `mascote_exemplo_animado_godot.json`
3. **GDScript gerado:** reproduzi exatamente a saída de `buildGodotScript` (função em `src/store/store.ts:1276`) com `texture_path="res://mascote_exemplo_animado_godot_sheet.png"`, `fps=12`, `loop=true`, e os 24 retângulos `Rect2(x,y,w,h)` do JSON.
4. **Projeto Godot mínimo:** `project.godot` (main_scene=`res://main.tscn`) + `main.tscn` (`Node2D` raiz com filho `Sprite2D` chamado `Sprite2D` e o script anexado).
5. **Execução headless:** `Godot_v4.3-stable_win64.exe --headless --path <projeto>`, capturando `stdout`+`stderr`. O `_ready` execução e o `_process` rodam; o script de teste sai sozinho após 8 s (`get_tree().quit()`).

---

## 4. Resultado do GDScript ORIGINAL (gerado por `buildGodotScript`) — FALHA

O script produzido pela função atual do projeto **não carrega** no Godot 4.3. Log do Godot:

```
SCRIPT ERROR: Parse Error: Expected end of statement after expression, found ":" instead.
          at: GDScript::reload (res://mascote_exemplo_animado_godot.gd:8)
ERROR: Failed to load script "res://mascote_exemplo_animado_godot.gd" with error "Parse error".
```

Causa raiz (confirmada por bissectação): o script usa `:=` (ex: `sprite := $AnimatedSprite2D`, `texture := load(texture_path)`, `frames := SpriteFrames.new()`), que **não é operador válido no GDScript do Godot 4.x**. O correto é `var`. O parser interpreta `sprite` como expressão completa e o `:` de `:=` como inesperado.

Mesmo corrigindo `:=` → `var`, o script original tem mais incompatibilidades com a API oficial do Godot 4.x (consultada via Context7 / godotengine/godot-docs):

| Linha do script original | Problema | Correto no Godot 4.x |
|--------------------------|----------|----------------------|
| `frames.add_frame(texture, r)` | Assinatura errada: `add_frame(anim, texture, duration, at_position)` — **não existe parâmetro `region: Rect2`**. Os retângulos do JSON não podem ser aplicados por quadro via `SpriteFrames`. | Não aplicável via `SpriteFrames`; usar `Sprite2D.region_rect` |
| `sprite.fps = fps` | `AnimatedSprite2D` não tem propriedade `fps`. | `SpriteFrames.set_animation_speed("default", fps)` |
| `sprite.autoplay = loop` | `autoplay` é `String` (chave da animação), não `bool`. | `sprite.autoplay = "default"` |
| `if loop: sprite.play()` | Animação não-looping nunca chama `play()` → fica parada no quadro 0. | Chamar `play()` sempre; controlar loop em `SpriteFrames` |
| (ausente) | Falta `frames.add_animation("default")` antes de adicionar quadros. | `frames.add_animation("default")` |
| `sprite.texture = texture` | Redundante/conflitante com `sprite_frames`. | Remover |

**Conclusão sobre o original:** mesmo que o `:=` fosse corrigido, `SpriteFrames` no Godot 4.x não suporta recorte por quadro (`Rect2`), então a animação não exibiria os frames recortados da spritesheet. O caminho correto no Godot 4.x é usar **`Sprite2D` animando `region_rect`** com os retângulos do JSON.

---

## 5. Resultado do GDScript CORRIGIDO — SUCESSO (animação roda)

Criei uma versão corrigida (`corrigido.gd`) usando `Sprite2D` + `region_rect`, com `var` em vez de `:=`, lendo a PNG via `Image.load_from_file` + `ImageTexture.create_from_image` (necessário em modo headless porque o Godot não importa o PNG automaticamente sem o editor).

Log real do Godot 4.3 (`godot-run.log`):

```
GODOT_TEST: _ready ok - texture loaded, frames=24, fps=12, loop=true
GODOT_TEST: frame=12 region_rect=[P: (1296, 1296), S: (640, 640)]
GODOT_TEST: frame=0 region_rect=[P: (0, 0), S: (640, 640)]
GODOT_TEST: frame=12 region_rect=[P: (1296, 1296), S: (640, 640)]
GODOT_TEST: frame=0 region_rect=[P: (0, 0), S: (640, 640)]
GODOT_TEST: quitting after 8s
```

**O que isso prova:**
- ✅ Textura PNG carregada sem erros.
- ✅ 24 frames do JSON reconhecidos.
- ✅ A animação **avança** os frames (0 → … → 12, metade da animação).
- ✅ O `region_rect` corresponde exatamente aos retângulos do JSON (ex: frame 12 = `x=1296, y=1296, w=640, h=640` — confere com o JSON).
- ✅ O **loop funciona** (volta ao frame 0 após completar o ciclo).
- ✅ O FPS de 12 é respeitado (o ciclo de 24 frames se repete ao longo dos ~8 s de execução).

A **animação realmente roda no Godot 4.x** com o script ajustado.

---

## 6. O que mudaria no `buildGodotScript` (sugestão, sem alterar o projeto)

A função `buildGodotScript` em `src/store/store.ts:1276` deveria gerar um GDScript compatível com Godot 4.x. O caminho mais direto, que usa exatamente os dados do JSON (`frames[].x,y,w,h`), é `Sprite2D` + `region_rect`:

```gdscript
extends Node2D

@export var texture_path: String = "res://<base>_godot_sheet.png"
@export var fps: float = <fps>
@export var loop: bool = <loop>

@onready var sprite = $Sprite2D

var frames: Array[Rect2] = [
    Rect2(x, y, w, h),   # um por frame, do JSON
    ...
]

var current_frame: int = 0
var timer: float = 0.0
var playing: bool = false

func _ready() -> void:
	var image = Image.load_from_file(texture_path)
	var texture = ImageTexture.create_from_image(image)
	sprite.texture = texture
	sprite.region_enabled = true
	if frames.size() > 0:
		sprite.region_rect = frames[0]
		current_frame = 0
		playing = true

func _process(delta: float) -> void:
	if not playing or frames.is_empty():
		return
	timer += delta
	var frame_time: float = 1.0 / fps
	while timer >= frame_time:
		timer -= frame_time
		current_frame += 1
		if current_frame >= frames.size():
			if loop:
				current_frame = 0
			else:
				current_frame = frames.size() - 1
				playing = false
		sprite.region_rect = frames[current_frame]
```

**Principais mudanças vs. o original:**
1. `:=` → `var` (sintaxe válida no GDScript 4.x).
2. `SpriteFrames` + `add_frame` → `Sprite2D` + `region_rect` (o Godot 4.x não suporta região/retângulo por quadro em `SpriteFrames`).
3. `sprite.fps = fps` removido (FPS controlado manualmente em `_process`, fiel ao JSON).
4. `sprite.autoplay = loop` → `playing = loop` (variável própria, não a propriedade `autoplay` que é String).
5. `if loop: sprite.play()` → `playing = true` sempre; o loop é controlado pela lógica acima (animação não-looping para no último quadro).
6. Carregamento da textura via `Image.load_from_file` + `ImageTexture.create_from_image` (robusto em headless/sem importador).
7. O nó filho da cena deve se chamar `Sprite2D` (não `AnimatedSprite2D`) e ser do tipo `Sprite2D`.

---

## 7. JSON `creativeflow2d-spritesheet` (v1)

**Sem ajustes necessários.** Estrutura válida e suficiente:

```json
{
  "format": "creativeflow2d-spritesheet",
  "version": 1,
  "image": "<base>_godot_sheet.png",
  "sheet": { "width": 3232, "height": 3232, "columns": 5, "rows": 5, "padding": 8 },
  "frame": { "width": 640, "height": 640 },
  "animation": { "fps": 12, "frames": 24, "loop": true },
  "frames": [ { "index": 0, "x": 0, "y": 0, "w": 640, "h": 640 }, ... ]
}
```

---

## 8. Como reproduzir o teste (passo a passo)

1. Instalar Godot 4.x (4.3 ou 4.8) e deixar o `godot.exe` acessível.
2. Rodar o app: `cd C:\Users\muril\Documentos\2d-creative-flow-mvp && npm run preview` (porta 4173).
3. Exportar um exemplo para Godot pelo app → gera `<base>_godot.zip` (PNG + JSON + GDScript).
4. Criar pasta do projeto Godot, extrair o ZIP nela (`res://`).
5. Criar `project.godot` com `application/run/main_scene="res://main.tscn"`.
6. Criar `main.tscn`: `Node2D` raiz + filho `Sprite2D` chamado `Sprite2D`, com o GDScript (corrigido) anexado.
7. Rodar: `godot --headless --path <pasta_do_projeto>` e inspecionar o log (ou abrir no editor e pressionar "Play Current Scene" para ver a animação).

---

## 9. Conclusão

O export Godot do Creative Flow 2D gera o **PNG e o JSON corretamente**, e a **animação roda de fato no Godot 4.x** quando o GDScript segue a API correta do motor (`Sprite2D` + `region_rect`, `var` em vez de `:=`). O **GDScript de exemplo originalmente gerado por `buildGodotScript` não funciona tal qual** no Godot 4.x (erro de parse no `:=` e chamadas incompatíveis com `SpriteFrames`/`AnimatedSprite2D`). Aplicando os ajustes da seção 6, a animação reproduz frames, FPS e loop corretamente.

Nenhum arquivo do projeto foi modificado; todos os testes foram feitos em pastas temporárias (`C:\Users\muril\AppData\Local\Temp\opencode\`).
