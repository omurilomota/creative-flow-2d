//! Creative Flow Studio — camada de interface nativa.
//!
//! Monta a janela desktop (egui/eframe) em torno do modelo puro de documento
//! do crate `studio-core`. Os módulos abaixo encapsulam cada região da shell:
//! toolbar, painel de camadas, canvas central, painel de propriedades e
//! linha do tempo de animação.

pub mod canvas_view;
pub mod layers_panel;
pub mod main_window;
pub mod timeline;
pub mod toolbar;

pub use main_window::MainWindow;
