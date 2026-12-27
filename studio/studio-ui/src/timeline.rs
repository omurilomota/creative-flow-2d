//! Linha do tempo de animação.
//!
//! Régua de quadros, controles de reprodução (play/pause, navegação) e
//! visualização de chaves (keyframes) por osso (track).

use eframe::egui;
use studio_core::Doc;

pub struct Timeline {
    /// Se o usuário está arrastando o playhead no momento.
    scrubbing: bool,
}

impl Timeline {
    pub fn new() -> Self {
        Self { scrubbing: false }
    }

    /// Desenha a linha do tempo dentro do painel inferior.
    ///
    /// `current_frame` e `playing` são mutados pelo usuário via botões e
    /// arrasto do playhead.
    pub fn ui(
        &mut self,
        ui: &mut egui::Ui,
        doc: &Doc,
        current_frame: &mut i32,
        playing: &mut bool,
    ) {
        ui.heading("Linha do tempo");
        ui.separator();

        // ---- Controles de reprodução e navegação ----
        ui.horizontal(|ui| {
            if ui.button("⏮").clicked() {
                *current_frame = 0;
                *playing = false;
            }
            if ui.button("◀").clicked() {
                *current_frame = current_frame.saturating_sub(1);
                *playing = false;
            }
            let label = if *playing { "⏸" } else { "▶" };
            if ui.button(label).clicked() {
                *playing = !*playing;
            }
            if ui.button("▶▶").clicked() {
                let max = doc.anim.duration.saturating_sub(1);
                *current_frame = (current_frame + 1).clamp(0, max);
                *playing = false;
            }
            if ui.button("⏭").clicked() {
                *current_frame = doc.anim.duration.saturating_sub(1);
                *playing = false;
            }

            ui.separator();
            ui.label(format!("Quadro: {}", current_frame));
            ui.separator();
            ui.label(format!("FPS: {}", doc.anim.fps));
        });

        ui.separator();

        // ---- Área da régua de quadros + tracks ----
        let total_height = {
            let duration = doc.anim.duration.max(1);
            let ruler_h = 34.0;
            let track_h = 20.0;
            let tracks_h = track_h * doc.anim.tracks.len() as f32;
            ruler_h + tracks_h + 12.0
        };
        let rect = ui.available_rect_before_wrap();
        let area = egui::Rect::from_min_size(rect.min, egui::vec2(rect.width(), total_height));
        let response = ui.allocate_rect(area, egui::Sense::click_and_drag());

        let painter = ui.painter();
        self.frame_ruler(painter, area, doc, *current_frame);

        // Arrasto do playhead na régua.
        if response.hovered()
            && ui.input(|i| i.pointer.button_pressed(egui::PointerButton::Primary))
        {
            self.scrubbing = true;
        }
        if self.scrubbing
            && ui.input(|i| i.pointer.button_released(egui::PointerButton::Primary))
        {
            self.scrubbing = false;
        }
        if self.scrubbing {
            if let Some(hover) = ui.input(|i| i.pointer.hover_pos()) {
                let duration = doc.anim.duration.max(1);
                let ruler_h = 34.0;
                let frame_w = area.width() / duration as f32;
                if hover.y >= area.min.y && hover.y <= area.min.y + ruler_h {
                    let frame = ((hover.x - area.min.x) / frame_w).round() as i32;
                    *current_frame = frame.clamp(0, duration - 1);
                }
            }
            ui.ctx().request_repaint();
        }
    }

    /// Desenha a régua de quadros, o playhead e as chaves de cada track.
    fn frame_ruler(
        &self,
        painter: &egui::Painter,
        area: egui::Rect,
        doc: &Doc,
        current_frame: i32,
    ) {
        let duration = doc.anim.duration.max(1);
        let ruler_h = 34.0;
        let track_h = 20.0;
        let ruler_rect = egui::Rect::from_min_size(area.min, egui::vec2(area.width(), ruler_h));

        // Fundo da régua.
        painter.rect_filled(ruler_rect, 0.0, egui::Color32::from_gray(245));
        painter.rect_stroke(
            ruler_rect,
            0.0,
            egui::Stroke::new(1.0, egui::Color32::from_gray(170)),
        );

        let frame_w = ruler_rect.width() / duration as f32;

        // Ticks de quadro (a cada 1, 5 ou 10 conforme a duração).
        let step = if duration > 60 {
            10
        } else if duration > 24 {
            5
        } else {
            1
        };
        for f in (0..duration).step_by(step) {
            let x = ruler_rect.min.x + f as f32 * frame_w;
            let is_major = step != 1 || f % 5 == 0;
            let stroke = if is_major {
                egui::Stroke::new(1.0, egui::Color32::from_gray(110))
            } else {
                egui::Stroke::new(1.0, egui::Color32::from_gray(190))
            };
            painter.line_segment(
                [
                    egui::pos2(x, ruler_rect.min.y),
                    egui::pos2(x, ruler_rect.max.y),
                ],
                stroke,
            );
            if is_major {
                painter.text(
                    egui::pos2(x + 3.0, ruler_rect.top() + 6.0),
                    egui::Align2::LEFT_TOP,
                    f.to_string(),
                    egui::TextStyle::Tiny,
                    egui::Color32::from_gray(90),
                );
            }
        }

        // Playhead (linha vermelha vertical).
        let play_x = ruler_rect.min.x + current_frame.clamp(0, duration - 1) as f32 * frame_w;
        let tracks_bottom = ruler_rect.bottom() + track_h * doc.anim.tracks.len() as f32;
        painter.line_segment(
            [
                egui::pos2(play_x, ruler_rect.top()),
                egui::pos2(play_x, tracks_bottom),
            ],
            egui::Stroke::new(2.0, egui::Color32::from_rgb(240, 70, 70)),
        );

        // ---- Chaves por track (osso) ----
        for (ti, track) in doc.anim.tracks.iter().enumerate() {
            let row_y = ruler_rect.bottom() + 6.0 + ti as f32 * track_h;
            painter.text(
                egui::pos2(ruler_rect.min.x + 4.0, row_y),
                egui::Align2::LEFT_TOP,
                &track.bone_id,
                egui::TextStyle::Small,
                egui::Color32::from_gray(100),
            );

            // Cada chave como um losango na linha da track.
            for key in &track.keys {
                let x = ruler_rect.min.x + key.frame as f32 * frame_w;
                let center = egui::pos2(x, row_y + track_h / 2.0);
                let size = 6.0;
                let key_rect = egui::Rect::from_center_size(center, egui::vec2(size, size));
                painter.rect_filled(key_rect, 2.0, egui::Color32::from_rgb(70, 130, 240));
                painter.rect_stroke(
                    key_rect,
                    2.0,
                    egui::Stroke::new(1.0, egui::Color32::from_rgb(30, 90, 200)),
                );
            }
        }
    }
}
