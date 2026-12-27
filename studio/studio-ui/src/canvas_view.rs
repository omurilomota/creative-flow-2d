//! Canvas central com grade quadriculada, zoom/pan e desenho de camadas.

use eframe::egui;
use studio_core::Doc;

/// Tamanho de um quadrado da grade de transparência (em pixels de tela).
const CHECKER_SIZE: f32 = 20.0;
/// Limites de zoom.
const MIN_SCALE: f32 = 0.05;
const MAX_SCALE: f32 = 10.0;

/// View do canvas: renderiza o documento com transformação de câmera (escala +
/// deslocamento) e processa interações de zoom e pan.
pub struct CanvasView {
    /// Deslocamento da câmera em pixels de tela.
    pub offset: egui::Vec2,
    /// Escala da câmera (1.0 = 1 pixel do documento = 1 pixel de tela).
    pub scale: f32,
    /// Ponto de início do arrasto de pan (tela).
    pan_start: Option<egui::Pos2>,
    /// Offset da câmera no momento em que o pan começou.
    offset_at_pan_start: egui::Vec2,
}

impl CanvasView {
    pub fn new() -> Self {
        Self {
            offset: egui::Vec2::ZERO,
            scale: 1.0,
            pan_start: None,
            offset_at_pan_start: egui::Vec2::ZERO,
        }
    }

    /// Desenha o canvas dentro de `ui`. `current_frame` é lido para o futuro
    /// suporte a cels por quadro.
    pub fn ui(&mut self, ui: &mut egui::Ui, doc: &Doc, _current_frame: &mut i32) {
        let size = ui.available_size();
        let (rect, _) = ui.allocate_exact_size(size, egui::Sense::click_and_drag());
        let painter = ui.painter();

        // Fundo checkerboard (representa transparência).
        self.paint_checkerboard(painter, rect);

        // Entrada: zoom, pan e fit-to-screen.
        self.handle_input(ui, rect);

        // Desenha cada camada com sua transformação (posição/escala de espaço do documento).
        for (index, layer) in doc.layers.iter().enumerate() {
            if !layer.visible {
                continue;
            }
            self.paint_layer(ui, painter, rect, index, layer);
        }

        // Borda da área de desenho.
        painter.rect_stroke(
            rect,
            0.0,
            egui::Stroke::new(1.0, egui::Color32::from_gray(90)),
        );
    }

    /// Pinta a grade quadriculada que preenche `rect` em espaço de tela.
    fn paint_checkerboard(&self, painter: &egui::Painter, rect: egui::Rect) {
        let color_a = egui::Color32::from_gray(213);
        let color_b = egui::Color32::from_gray(230);
        let size = CHECKER_SIZE;

        let min_x = (rect.min.x / size).floor() as i32;
        let max_x = (rect.max.x / size).ceil() as i32;
        let min_y = (rect.min.y / size).floor() as i32;
        let max_y = (rect.max.y / size).ceil() as i32;

        for y in min_y..=max_y {
            for x in min_x..=max_x {
                if (x + y) % 2 == 0 {
                    continue;
                }
                painter.rect_filled(
                    egui::Rect::from_min_size(
                        egui::pos2(x as f32 * size, y as f32 * size),
                        egui::vec2(size, size),
                    ),
                    0.0,
                    color_a,
                );
            }
        }
    }

    /// Processa roda do mouse (zoom), arrasto (pan) e tecla F (ajustar à tela).
    fn handle_input(&mut self, ui: &mut egui::Ui, rect: egui::Rect) {
        let ctx = ui.ctx();
        let input = ctx.input(|i| i.clone());

        // ---- Zoom com a roda do mouse, ancorado no cursor ----
        if let Some(hover) = input.pointer.hover_pos() {
            if rect.contains(hover) && input.scroll_delta.y.abs() > 0.0 {
                // Ponto do documento sob o cursor antes do zoom.
                let before = (hover - rect.center() - self.offset) / self.scale;
                let factor = (-input.scroll_delta.y * 0.001).exp();
                let new_scale = (self.scale * factor).clamp(MIN_SCALE, MAX_SCALE);
                // Reposiciona o offset para que o ponto sob o cursor fique fixo.
                self.offset = hover - rect.center() - before * new_scale;
                self.scale = new_scale;
            }
        }

        // ---- Pan: botão direito do mouse, ou tecla H + arrasto esquerdo ----
        let right_drag = input.pointer.button_down(egui::PointerButton::Secondary);
        let h_drag =
            input.key_down(egui::Key::H) && input.pointer.button_down(egui::PointerButton::Primary);
        let want_pan = right_drag || h_drag;

        if want_pan {
            if let Some(hover) = input.pointer.hover_pos() {
                if self.pan_start.is_none() {
                    self.pan_start = Some(hover);
                    self.offset_at_pan_start = self.offset;
                }
                let delta = hover - self.pan_start.unwrap();
                self.offset = self.offset_at_pan_start + delta;
            }
        } else {
            self.pan_start = None;
        }

        // ---- Ajustar à tela (F) ----
        if input.key_pressed(egui::Key::F) {
            self.fit_to_screen(rect, doc);
        }
    }

    /// Ajusta escala e deslocamento para que o documento caiba na área visível.
    fn fit_to_screen(&mut self, rect: egui::Rect, doc: &Doc) {
        let doc_w = doc.width.max(1) as f32;
        let doc_h = doc.height.max(1) as f32;
        let pad = 40.0;
        let available = rect.size() - egui::vec2(pad * 2.0, pad * 2.0);
        if available.x <= 0.0 || available.y <= 0.0 {
            return;
        }
        let scale = (available.x / doc_w).min(available.y / doc_h).clamp(MIN_SCALE, MAX_SCALE);
        self.scale = scale;
        self.offset = rect.center() - egui::vec2(doc_w, doc_h) * scale / 2.0;
    }

    /// Converte um ponto do espaço do documento para pixels de tela.
    fn doc_to_screen(&self, rect: egui::Rect, p: egui::Pos2) -> egui::Pos2 {
        rect.center() + egui::vec2(p.x * self.scale, p.y * self.scale) + self.offset
    }

    /// Desenha a representação visual de uma camada no canvas.
    ///
    /// Como o `studio-core` armazena apenas o ID do raster (não os pixels),
    /// cada camada é renderizada como um bloco colorido com seu nome — um
    /// placeholder até a integração real de decodificação de imagem.
    fn paint_layer(
        &mut self,
        ui: &mut egui::Ui,
        painter: &egui::Painter,
        rect: egui::Rect,
        index: usize,
        layer: &studio_core::Layer,
    ) {
        let color = layer_color(&layer.id);

        // Tamanho do bloco de arte em espaço do documento.
        let art_w = 160.0;
        let art_h = 110.0;
        // Deslocamento escalonado por camada para distinguir umas das outras.
        let offset = 42.0 * index as f32;
        let doc_pos = egui::pos2(40.0 + offset, 40.0 + offset);

        let screen_min = self.doc_to_screen(rect, doc_pos);
        let screen_max = self.doc_to_screen(rect, egui::pos2(doc_pos.x + art_w, doc_pos.y + art_h));
        let screen_rect = egui::Rect::from_two_pos(screen_min, screen_max);

        // Preenchimento.
        painter.rect_filled(screen_rect, 6.0, color);
        // Borda.
        painter.rect_stroke(
            screen_rect,
            6.0,
            egui::Stroke::new(1.2, color.linear_multiply(0.7)),
        );

        // Nome da camada no centro do bloco.
        let (r, g, b, _a) = color.to_tuple();
        let brightness = (r as f32).max(g as f32).max(b as f32) / 255.0;
        let text_color = if brightness > 0.55 {
            egui::Color32::from_black_alpha(120)
        } else {
            egui::Color32::WHITE
        };
        painter.text(
            screen_rect.center(),
            egui::Align2::CENTER_CENTER,
            &layer.name,
            egui::TextStyle::Small,
            text_color,
        );

        // Indicador de camada travada.
        if layer.locked {
            painter.text(
                egui::pos2(screen_rect.min.x + 6.0, screen_rect.min.y + 6.0),
                egui::Align2::LEFT_TOP,
                "🔒",
                egui::TextStyle::Small,
                egui::Color32::WHITE,
            );
        }

        // Indicador de camada tipo "parte".
        if layer.is_part {
            painter.text(
                egui::pos2(screen_rect.max.x - 6.0, screen_rect.min.y + 6.0),
                egui::Align2::RIGHT_TOP,
                "● parte",
                egui::TextStyle::Tiny,
                egui::Color32::from_rgb(255, 215, 0),
            );
        }

        // Área sensível para selecionar a camada (clique).
        let response = ui.interact(
            screen_rect,
            ui.id().with(layer.id.clone()),
            egui::Sense::click(),
        );
        if response.clicked() {
            ui.ctx().request_repaint();
            let _ = ui; // placeholder: seleção poderia ser exposta ao host.
        }
        let _ = response;
    }
}

/// Deriva uma cor opaca a partir do ID da camada, para distingui-las visualmente.
fn layer_color(id: &str) -> egui::Color32 {
    let mut h: u32 = 0;
    for b in id.bytes() {
        h = h.wrapping_mul(31).wrapping_add(b as u32);
    }
    let r = ((h >> 16) & 0xFF) as u8;
    let g = ((h >> 8) & 0xFF) as u8;
    let b = (h & 0xFF) as u8;
    egui::Color32::from_rgb(r, g, b).linear_multiply(0.50)
}
