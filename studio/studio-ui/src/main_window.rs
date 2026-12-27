//! Janela principal do Creative Flow Studio.
//!
//! Orquestra toolbar (topo), painel de camadas (esquerda), canvas central,
//! painel de propriedades (direita) e linha do tempo (base) em torno de um
//! único `Doc` do `studio-core`.

use crate::{canvas_view::CanvasView, layers_panel::LayersPanel, timeline::Timeline, toolbar::Toolbar};
use eframe::egui;
use studio_core::{document, Doc};

/// Estado da aplicação e raiz da interface egui/eframe.
pub struct MainWindow {
    /// Documento aberto atualmente.
    pub doc: Doc,
    /// Quadro corrente da animação.
    pub current_frame: i32,
    /// Se a reprodução está em andamento.
    pub playing: bool,
    /// Instante da última atualização (usado para avançar o quadro na reprodução).
    pub last_update: std::time::Instant,
    /// Barra de ferramentas superior.
    pub toolbar: Toolbar,
    /// Painel esquerdo de camadas.
    pub layers_panel: LayersPanel,
    /// Canvas central com zoom/pan.
    pub canvas: CanvasView,
    /// Linha do tempo inferior.
    pub timeline: Timeline,
}

impl MainWindow {
    /// Cria uma nova janela com um documento vazio de exemplo.
    pub fn new() -> Self {
        let doc = document::create_doc("Sem título", 1280, 720);

        Self {
            doc,
            current_frame: 0,
            playing: false,
            last_update: std::time::Instant::now(),
            toolbar: Toolbar::new(),
            layers_panel: LayersPanel::new(),
            canvas: CanvasView::new(),
            timeline: Timeline::new(),
        }
    }

    /// Desenha toda a interface para o frame corrente.
    pub fn ui(&mut self, ctx: &egui::Context) {
        // Avança a reprodução quando estiver tocando.
        if self.playing {
            let now = std::time::Instant::now();
            let dt = now.duration_since(self.last_update).as_secs_f32();
            self.last_update = now;
            let fps = self.doc.anim.fps.max(1) as f32;
            let frame_dt = dt * fps;
            self.current_frame = (self.current_frame as f32 + frame_dt) as i32;
            let duration = self.doc.anim.duration.max(1);
            if self.current_frame >= duration {
                if self.doc.anim.loop_ {
                    self.current_frame %= duration;
                } else {
                    self.current_frame = duration - 1;
                    self.playing = false;
                }
            }
            ctx.request_repaint();
        }

        // ---- Barra de ferramentas (topo) ----
        egui::TopBottomPanel::top("top_toolbar").show(ctx, |ui| {
            self.toolbar.ui(ui, &mut self.doc);
        });

        // ---- Painel de camadas (esquerda) ----
        egui::SidePanel::left("layers_panel")
            .default_width(240.0)
            .resizable(true)
            .show(ctx, |ui| {
                self.layers_panel.ui(ui, &mut self.doc);
            });

        // ---- Painel de propriedades (direita) ----
        egui::SidePanel::right("properties_panel")
            .default_width(260.0)
            .resizable(true)
            .show(ctx, |ui| {
                ui.heading("Propriedades");
                ui.separator();
                ui.label("Selecione um elemento para editar");
                ui.add_space(8.0);
                if ui.button("Nova camada").clicked() {
                    let layer = document::new_layer("Camada");
                    document::insert_layer(&mut self.doc, layer, None);
                }
                if ui.button("Novo osso").clicked() {
                    let bone = studio_core::document::new_bone("Osso");
                    studio_core::document::insert_bone(&mut self.doc, bone);
                }
            });

        // ---- Linha do tempo (base) ----
        egui::BottomPanel::bottom("timeline_panel")
            .default_height(150.0)
            .resizable(true)
            .show(ctx, |ui| {
                self.timeline
                    .ui(ui, &mut self.doc, &mut self.current_frame, &mut self.playing);
            });

        // ---- Canvas central ----
        egui::CentralPanel::default().show(ctx, |ui| {
            self.canvas.ui(ui, &self.doc, &mut self.current_frame);
        });
    }

    /// Inicia o loop nativo efgui.
    pub fn run(self) {
        let options = eframe::NativeOptions::default();
        let _ = eframe::run_native(
            "Creative Flow Studio",
            options,
            Box::new(|_cc| Box::new(self)),
        );
    }
}

impl eframe::App for MainWindow {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.ui(ctx);
    }
}
