//! Rendering pipeline and 2D canvas operations for Creative Flow Studio.

use studio_core::{CanvasSize, Project};

/// Renders a project to a canvas of the given size.
pub fn render(project: &Project, size: CanvasSize) -> String {
    format!(
        "Rendering project '{}' (id={}) on canvas {}x{}",
        project.name, project.id, size.width, size.height
    )
}
