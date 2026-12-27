//! Painel esquerdo de camadas.
//!
//! Lista as camadas do documento com controles de visibilidade, bloqueio,
//! indicação de parte, ordenação, renomeação e exclusão.

use eframe::egui;
use studio_core::{document, Doc};

/// Ação pendente registrada durante a renderização e aplicada depois do loop
/// para evitar empréstimos simultâneos sobre o documento.
enum LayerAction {
    ToggleVisible { index: usize },
    ToggleLocked { index: usize },
    StartRename { index: usize, name: String },
    ApplyRename { name: String },
    CancelRename,
    Remove { index: usize },
    MoveUp { index: usize },
    MoveDown { index: usize },
}

pub struct LayersPanel {
    /// Índice da camada em renomeação inline (None se nenhuma).
    rename_target: Option<usize>,
    /// Buffer de texto da renomeação em andamento.
    rename_buffer: String,
}

impl LayersPanel {
    pub fn new() -> Self {
        Self {
            rename_target: None,
            rename_buffer: String::new(),
        }
    }

    pub fn ui(&mut self, ui: &mut egui::Ui, doc: &mut Doc) {
        ui.heading("Camadas");
        ui.separator();

        if ui.button("+ Nova camada").clicked() {
            let layer = document::new_layer("Camada");
            document::insert_layer(doc, layer, None);
        }
        ui.separator();

        let mut actions: Vec<LayerAction> = Vec::new();

        egui::ScrollArea::vertical().show(ui, |ui| {
            // Renderiza camadas (somente empréstimo imutável durante o loop).
            for (i, layer) in doc.layers.iter().enumerate() {
                ui.group(|ui| {
                    ui.horizontal(|ui| {
                        // ---- Visibilidade (ícone de olho) ----
                        let eye_icon = if layer.visible { "👁" } else { "🙈" };
                        if ui.button(eye_icon).clicked() {
                            actions.push(LayerAction::ToggleVisible { index: i });
                        }

                        // ---- Bloqueio (ícone de cadeado) ----
                        let lock_icon = if layer.locked { "🔒" } else { "🔓" };
                        if ui.button(lock_icon).clicked() {
                            actions.push(LayerAction::ToggleLocked { index: i });
                        }

                        // ---- Indicador de parte (is_part) ----
                        if layer.is_part {
                            ui.label("●").tooltip_text("Camada de parte (is_part)");
                        }

                        // ---- Nome da camada ----
                        if self.rename_target == Some(i) {
                            ui.text_edit_singleline(&mut self.rename_buffer);
                            if ui.input(|i| i.key_pressed(egui::Key::Enter)) {
                                actions.push(LayerAction::ApplyRename {
                                    name: std::mem::take(&mut self.rename_buffer),
                                });
                            }
                            if ui.button("✔").clicked() {
                                actions.push(LayerAction::ApplyRename {
                                    name: std::mem::take(&mut self.rename_buffer),
                                });
                            }
                            if ui.button("✖").clicked() {
                                actions.push(LayerAction::CancelRename);
                            }
                        } else {
                            let name_btn = layer.name.clone();
                            if ui.button(&name_btn).clicked() {
                                actions.push(LayerAction::StartRename {
                                    index: i,
                                    name: layer.name.clone(),
                                });
                            }
                        }

                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            // ---- Excluir ----
                            if ui.button("🗑").clicked() {
                                actions.push(LayerAction::Remove { index: i });
                            }
                            // ---- Mover para baixo ----
                            if ui.button("▼").clicked() {
                                actions.push(LayerAction::MoveDown { index: i });
                            }
                            // ---- Mover para cima ----
                            if ui.button("▲").clicked() {
                                actions.push(LayerAction::MoveUp { index: i });
                            }
                        });
                    });

                    // Dica com metadados da camada.
                    ui.label(format!("ID: {}", layer.id)).tooltip_text(format!(
                        "Nome: {}\nVisível: {}\nTravada: {}\nParte: {}\nBone: {:?}\nImagem: {:?}\nCels: {}",
                        layer.name,
                        layer.visible,
                        layer.locked,
                        layer.is_part,
                        layer.bone_id,
                        layer.image,
                        layer.cels.len()
                    ));
                });
            }
        });

        // ---- Aplica as ações registradas ----
        for action in actions {
            match action {
                LayerAction::ToggleVisible { index } => {
                    if let Some(l) = doc.layers.get_mut(index) {
                        l.visible = !l.visible;
                    }
                }
                LayerAction::ToggleLocked { index } => {
                    if let Some(l) = doc.layers.get_mut(index) {
                        l.locked = !l.locked;
                    }
                }
                LayerAction::StartRename { index, name } => {
                    self.rename_target = Some(index);
                    self.rename_buffer = name;
                }
                LayerAction::ApplyRename { name } => {
                    if let Some(index) = self.rename_target {
                        if let Some(l) = doc.layers.get_mut(index) {
                            l.name = name;
                        }
                        self.rename_target = None;
                        self.rename_buffer.clear();
                    }
                }
                LayerAction::CancelRename => {
                    self.rename_target = None;
                    self.rename_buffer.clear();
                }
                LayerAction::Remove { index } => {
                    if let Some(layer) = doc.layers.get(index) {
                        let id = layer.id.clone();
                        document::remove_layer(doc, &id);
                    }
                    if self.rename_target == Some(index) {
                        self.rename_target = None;
                        self.rename_buffer.clear();
                    }
                }
                LayerAction::MoveUp { index } => {
                    if index > 0 {
                        doc.layers.swap(index - 1, index);
                        self.adjust_rename_target(index, index - 1);
                    }
                }
                LayerAction::MoveDown { index } => {
                    if index + 1 < doc.layers.len() {
                        doc.layers.swap(index, index + 1);
                        self.adjust_rename_target(index, index + 1);
                    }
                }
            }
        }
    }

    /// Atualiza o alvo de renomeação quando duas camadas trocam de posição.
    fn adjust_rename_target(&mut self, a: usize, b: usize) {
        match self.rename_target {
            Some(i) if i == a => self.rename_target = Some(b),
            Some(i) if i == b => self.rename_target = Some(a),
            _ => {}
        }
    }
}
