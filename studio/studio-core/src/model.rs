use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/**
 * 2D Creative Flow — pure document model.
 * Everything in this file is serialisable plain data (no GUI, no canvas).
 */

pub type RasterId = String;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vec2 {
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// A layer is a stack entry. It may hold one raster ("base drawing") and/or
/// manual frame-by-frame cels keyed by frame number.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Layer {
    pub id: String,
    pub name: String,
    pub visible: bool,
    pub locked: bool,
    /// Marked as an independent character part.
    pub is_part: bool,
    /// Bone this layer follows rigidly (null = not attached).
    pub bone_id: Option<String>,
    /// Pivot in the layer's own art space (document coordinates at rest pose).
    pub pivot: Option<Vec2>,
    /// Base raster: shown when the layer has no cels.
    pub image: Option<RasterId>,
    /// Frame-by-frame cels. Key = frame number (as string for JSON).
    pub cels: HashMap<String, RasterId>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Bone {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    /// Rest origin, in the parent bone's local space (document space for roots).
    pub x: f32,
    pub y: f32,
    /// Rest direction, radians, in the parent's local space.
    pub rotation: f32,
    /// Length in the bone's own local units.
    pub length: f32,
}

/// Pose offsets relative to the rest pose.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Pose {
    pub dx: f32,
    pub dy: f32,
    pub rotation: f32,
    pub scale_x: f32,
    pub scale_y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Key {
    pub frame: i32,
    /// Curve for the segment leaving this key (default: linear).
    pub easing: Easing,
    #[serde(flatten)]
    pub pose: Pose,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum Easing {
    Linear,
    EaseIn,
    EaseOut,
    EaseInOut,
    Step,
}

impl Default for Easing {
    fn default() -> Self {
        Easing::Linear
    }
}

impl Easing {
    pub fn as_str(&self) -> &'static str {
        match self {
            Easing::Linear => "linear",
            Easing::EaseIn => "ease-in",
            Easing::EaseOut => "ease-out",
            Easing::EaseInOut => "ease-in-out",
            Easing::Step => "step",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "linear" => Some(Easing::Linear),
            "ease-in" => Some(Easing::EaseIn),
            "ease-out" => Some(Easing::EaseOut),
            "ease-in-out" => Some(Easing::EaseInOut),
            "step" => Some(Easing::Step),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub bone_id: String,
    pub keys: Vec<Key>,
}

/// Named, frame-bounded span of the animation (one action).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnimationClip {
    pub name: String,
    pub start_frame: i32,
    pub end_frame: i32,
    pub loop_: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnimSettings {
    pub fps: i32,
    pub duration: i32,
    pub loop_: bool,
    pub tracks: Vec<Track>,
    /// Action clips that slice the timeline into named segments (idle, walk, punch…).
    pub clips: Vec<AnimationClip>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Doc {
    pub version: i32,
    pub name: String,
    pub width: i32,
    pub height: i32,
    /// Bottom → top paint order.
    pub layers: Vec<Layer>,
    pub bones: Vec<Bone>,
    pub anim: AnimSettings,
}

pub const DOC_VERSION: i32 = 1;

pub const ZERO_POSE: Pose = Pose {
    dx: 0.0,
    dy: 0.0,
    rotation: 0.0,
    scale_x: 1.0,
    scale_y: 1.0,
};

pub const LIMITS: Limits = Limits {
    min_size: 16,
    max_size: 2048,
    min_fps: 1,
    max_fps: 60,
    min_duration: 1,
    max_duration: 240,
};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Limits {
    pub min_size: i32,
    pub max_size: i32,
    pub min_fps: i32,
    pub max_fps: i32,
    pub min_duration: i32,
    pub max_duration: i32,
}

impl Doc {
    pub fn new(name: &str, width: i32, height: i32) -> Self {
        Doc {
            version: DOC_VERSION,
            name: name.to_string(),
            width,
            height,
            layers: Vec::new(),
            bones: Vec::new(),
            anim: AnimSettings {
                fps: 12,
                duration: 24,
                loop_: true,
                tracks: Vec::new(),
                clips: Vec::new(),
            },
        }
    }

    pub fn collect_raster_ids(&self) -> Vec<String> {
        let mut ids = std::collections::HashSet::new();
        for layer in &self.layers {
            if let Some(image) = &layer.image {
                ids.insert(image.clone());
            }
            for id in layer.cels.values() {
                ids.insert(id.clone());
            }
        }
        ids.into_iter().collect()
    }

    pub fn layers_with_art(&self) -> Vec<&Layer> {
        self.layers
            .iter()
            .filter(|l| l.image.is_some() || !l.cels.is_empty())
            .collect()
    }

    pub fn bound_layers_of(&self, bone_id: &str) -> Vec<&Layer> {
        self.layers
            .iter()
            .filter(|l| l.bone_id.as_ref() == Some(bone_id))
            .collect()
    }

    pub fn prune_tracks(&mut self) {
        self.anim
            .tracks
            .retain(|t| self.bones.iter().any(|b| b.id == t.bone_id));
    }
}
