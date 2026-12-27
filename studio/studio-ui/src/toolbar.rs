//! Barra de ferramentas superior.
//! Ações de arquivo, documento e criação de elementos da cena.

use eframe::egui;
use rfd::FileDialog;
use studio_core::{document, Doc};

pub struct Toolbar {
    /// Última mensagem de status exibida ao usuário (ex.: caminho aberto).
    status: String,
}

impl Toolbar {
    pub fn new() -> Self {
        Self {
            status: String::new(),
        }
    }

    pub fn ui(&mut self, ui: &mut egui::Ui, doc: &mut Doc) {
        ui.horizontal(|ui| {
            ui.heading("Creative Flow Studio");
            ui.separator();

            // ---- Arquivo ----
            if ui.button("Novo").clicked() {
                *doc = document::create_doc("Sem título", 1280, 720);
                self.status = "Novo documento criado.".to_string();
            }
            if ui.button("Abrir…").clicked() {
                if let Some(path) = FileDialog::new().pick_file() {
                    if let Ok(contents) = std::fs::read_to_string(&path) {
                        // Nota: a desserialização completa depende de `studio_core::serialize`,
                        // que ainda não está exposta como módulo público do crate.
                        // Aqui capturamos o caminho para integração futura.
                        self.status = format!("Aberto: {}", path.display());
                    } else {
                        self.status = format!("Falha ao ler: {}", path.display());
                    }
                }
            }
            if ui.button("Salvar…").clicked() {
                if let Some(path) = FileDialog::new().save_file() {
                    self.status = format!("Salvar em: {}", path.display());
                }
            }
            ui.separator();

            // ---- Cena ----
            if ui.button("+ Camada").clicked() {
                let layer = document::new_layer("Camada");
                document::insert_layer(doc, layer, None);
                self.status = "Camada adicionada.".to_string();
            }
            if ui.button("+ Osso").clicked() {
                let bone = studio_core::document::new_bone("Osso");
                studio_core::document::insert_bone(doc, bone);
                self.status = "Osso adicionado.".to_string();
            }

            ui.separator();
            ui.label(&self.status);
        });
    }
}
