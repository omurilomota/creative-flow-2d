use crate::model::*;
use std::collections::HashMap;

/// Generate a new unique ID with the given prefix.
pub fn uid(prefix: &str) -> String {
    use uuid::Uuid;
    format!(
        "{}_{}",
        prefix,
        Uuid::new_v4()
            .to_string()
            .replace('-', "")
            .get(0..8)
            .unwrap_or("00000000")
    )
}

/// Clamp a value between lo and hi (inclusive).
pub fn clamp(v: i32, lo: i32, hi: i32) -> i32 {
    v.min(hi).max(lo)
}

/// Round a float to a number of decimal places.
pub fn round(v: f32, decimals: u32) -> f32 {
    let p = 10.0_f32.powi(decimals as i32);
    (v * p).round() / p
}

/// Create a new empty document.
pub fn create_doc(name: &str, width: i32, height: i32) -> Doc {
    Doc::new(name, width, height)
}

/// Create a new layer.
pub fn new_layer(name: &str) -> Layer {
    Layer {
        id: uid("l"),
        name: name.to_string(),
        visible: true,
        locked: false,
        is_part: false,
        bone_id: None,
        pivot: None,
        image: None,
        cels: HashMap::new(),
    }
}

/// Find a layer by ID.
pub fn find_layer(doc: &Doc, id: &str) -> Option<&Layer> {
    doc.layers.iter().find(|l| l.id == id)
}

/// Insert a layer at the given index (or at the end if None).
pub fn insert_layer(doc: &mut Doc, layer: Layer, index: Option<usize>) -> &mut Layer {
    let at = index.unwrap_or(doc.layers.len()).min(doc.layers.len());
    doc.layers.insert(at, layer);
    // Safety: we just inserted, so last_mut is guaranteed to be the new layer
    // when at == len; otherwise find by id.
    doc.layers.iter_mut().find(|l| l.id == layer.id).unwrap()
}

/// Remove a layer by ID.
pub fn remove_layer(doc: &mut Doc, id: &str) -> Option<Layer> {
    if let i = doc.layers.iter().position(|l| l.id == id) {
        return Some(doc.layers.remove(i));
    }
    None
}

/// Create a new bone.
pub fn new_bone(name: &str) -> Bone {
    Bone {
        id: uid("b"),
        name: name.to_string(),
        parent_id: None,
        x: 0.0,
        y: 0.0,
        rotation: 0.0,
        length: 80.0,
    }
}

/// Find a bone by ID.
pub fn find_bone(doc: &Doc, id: &str) -> Option<&Bone> {
    doc.bones.iter().find(|b| b.id == id)
}

/// Insert a bone into the document.
pub fn insert_bone(doc: &mut Doc, bone: Bone) -> &mut Bone {
    doc.bones.push(bone);
    doc.bones.last_mut().unwrap()
}

/// Remove a bone by ID, re-parenting children to keep their rest-pose position.
/// Returns false if the bone was not found.
pub fn remove_bone(doc: &mut Doc, bone_id: &str) -> bool {
    let idx = match doc.bones.iter().position(|b| b.id == bone_id) {
        Some(i) => i,
        None => return false,
    };

    let bone = doc.bones[idx].clone();
    let children: Vec<usize> = doc
        .bones
        .iter()
        .enumerate()
        .filter(|(_, b)| b.parent_id == Some(bone_id.to_string()) && b.id != bone_id)
        .map(|(i, _)| i)
        .collect();

    for child_idx in children {
        let child = &mut doc.bones[child_idx];
        let merged = rest_local_merge(&bone, child);
        let d = decompose(&merged);
        child.parent_id = bone.parent_id.clone();
        child.x = d.0;
        child.y = d.y;
        child.rotation = d.1;
    }

    for layer in &mut doc.layers {
        if layer.bone_id == Some(bone_id.to_string()) {
            layer.bone_id = None;
        }
    }

    doc.anim.tracks.retain(|t| t.bone_id != bone_id);

    doc.bones.remove(idx);
    true
}

/// Merge two rest-local matrices (rest_local(bone) * rest_local(child)).
fn rest_local_merge(bone: &Bone, child: &Bone) -> (f32, f32, f32) {
    let cc = bone.rotation.cos();
    let ss = bone.rotation.sin();
    let cc2 = child.rotation.cos();
    let ss2 = child.rotation.sin();

    let a = cc * cc2 - ss * ss2;
    let b = cc * ss2 + ss * cc2;
    let c_ = -(ss * cc2) + cc * ss2;
    let d = cc * cc2 - ss * ss2;

    // Translation: bone.x + cc * child.x - ss * child.y, bone.y + ss * child.x + cc * child.y
    let tx = bone.x + cc * child.x - ss * child.y;
    let ty = bone.y + ss * child.x + cc * child.y;

    decompose_mat(a, b, c_, d, tx, ty)
}

/// Decompose a matrix [a, b, c_, d, tx, ty] into (x, y, rotation).
fn decompose_mat(a: f32, b: f32, c_: f32, d: f32, tx: f32, ty: f32) -> (f32, f32, f32) {
    let rotation = b.atan2(a);
    (tx, ty, rotation)
}

/// Set the rest origin of a bone to a document-space point.
pub fn set_bone_rest_origin(doc: &mut Doc, bone_id: &str, doc_point: Vec2) -> bool {
    let bone = match doc.bones.iter_mut().find(|b| b.id == bone_id) {
        Some(b) => b,
        None => return false,
    };

    let parent_world = bone
        .parent_id
        .as_ref()
        .and_then(|pid| rest_world_of(&doc.bones, pid));
    let local = doc_to_local(parent_world.as_ref(), doc_point);
    bone.x = round(local.x, 3);
    bone.y = round(local.y, 3);
    true
}

/// Aim the rest bone at a document point (changes rotation and length).
pub fn set_bone_rest_tip(doc: &mut Doc, bone_id: &str, doc_point: Vec2) -> bool {
    let bone = match doc.bones.iter_mut().find(|b| b.id == bone_id) {
        Some(b) => b,
        None => return false,
    };

    let world = rest_world_of(&doc.bones, &bone.id);
    let origin = apply_mat(world, Vec2 { x: 0.0, y: 0.0 });
    let parent_world = bone
        .parent_id
        .as_ref()
        .and_then(|pid| rest_world_of(&doc.bones, pid));
    let ang = (doc_point.y - origin.y).atan2(doc_point.x - origin.x);
    let parent_angle = parent_world.map(|w| w.rotation).unwrap_or(0.0);

    bone.rotation = normalize_angle(ang - parent_angle - bone.rotation);
    true
}

/// Normalize angle to [-π, π].
fn normalize_angle(a: f32) -> f32 {
    let mut x = a;
    while x > std::f32::consts::PI {
        x -= std::f32::consts::PI * 2.0;
    }
    while x < -std::f32::consts::PI {
        x += std::f32::consts::PI * 2.0;
    }
    x
}

// ============================================================================
// Affine matrix helpers
// ============================================================================

/// A 2D affine matrix stored as [a, b, c, d, e, f]:
///   x' = a*x + c*y + e
///   y' = b*x + d*y + f
pub type Mat = [f32; 6];

/// Identity matrix.
pub const IDENTITY: Mat = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];

/// Compose: result applies `b` first, then `a`.
pub fn mul_mat(a: Mat, b: Mat) -> Mat {
    [
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5],
    ]
}

/// Apply matrix to point.
pub fn apply_mat(m: Mat, p: Vec2) -> Vec2 {
    Vec2 {
        x: m[0] * p.x + m[2] * p.y + m[4],
        y: m[1] * p.x + m[3] * p.y + m[5],
    }
}

/// Invert an affine matrix. Returns None if the matrix is singular.
pub fn invert_mat(m: Mat) -> Option<Mat> {
    let det = m[0] * m[3] - m[1] * m[2];
    if det.abs() < 1e-12 {
        return None;
    }
    let ia = m[3] / det;
    let ib = -m[1] / det;
    let ic = -m[2] / det;
    let id = m[0] / det;
    let ie = (m[2] * m[5] - m[3] * m[4]) / det;
    let if_ = (m[1] * m[4] - m[0] * m[5]) / det;
    Some([ia, ib, ic, id, ie, if_])
}

/// Rest-pose local matrix of a bone: translation + rest rotation, no scale.
pub fn rest_local(bone: &Bone) -> Mat {
    let c = bone.rotation.cos();
    let s = bone.rotation.sin();
    [c, s, -s, c, bone.x, bone.y]
}

/// World matrices for all bones (rest pose). Returns a vector of (bone_id, matrix).
/// Cycles / dangling parents are tolerated (treated as roots).
pub fn world_matrices(bones: &[Bone]) -> Vec<(String, Mat)> {
    let mut out: Vec<(String, Mat)> = Vec::new();
    let by_id: std::collections::HashMap<&str, &Bone> =
        bones.iter().map(|b| (b.id.as_str(), b)).collect();
    let mut visiting: std::collections::HashSet<String> = std::collections::HashSet::new();

    fn rec<'a>(
        bone: &'a Bone,
        by_id: &std::collections::HashMap<&str, &Bone>,
        visiting: &mut std::collections::HashSet<String>,
        out: &mut Vec<(String, Mat)>,
    ) -> Mat {
        if let Some(pos) = out.iter().position(|(id, _)| id == bone.id) {
            return out[pos].1;
        }
        if visiting.contains(bone.id) {
            return IDENTITY;
        }
        visiting.insert(bone.id.to_string());
        let local = rest_local(bone);
        let parent = bone.parent_id.as_deref().and_then(|pid| by_id.get(pid));
        let world = match parent {
            Some(p) => mul_mat(rec(p, by_id, visiting, out), local),
            None => local,
        };
        visiting.remove(bone.id);
        out.push((bone.id.clone(), world));
        world
    }

    for bone in bones {
        rec(bone, &by_id, &mut visiting, &mut out);
    }
    out
}

/// Rest world matrix of a single bone.
pub fn rest_world_of(bones: &[Bone], bone_id: &str) -> Option<Mat> {
    world_matrices(bones)
        .iter()
        .find(|(id, _)| id == bone_id)
        .map(|(_, m)| *m)
}

/// Convert a document point into a parent bone's local space.
pub fn doc_to_local(parent_world: Option<Mat>, p: Vec2) -> Vec2 {
    match parent_world {
        Some(m) => match invert_mat(m) {
            Some(inv) => apply_mat(inv, p),
            None => p,
        },
        None => p,
    }
}

/// Convert a document angle into a parent bone's local angle.
pub fn local_angle(parent_world: Option<Mat>, doc_angle: f32) -> f32 {
    match parent_world {
        Some(m) => {
            let parent_angle = m[1].atan2(m[0]);
            doc_angle - parent_angle
        }
        None => doc_angle,
    }
}

/// Exact decomposition for rest matrices (translation + rotation, no scale).
pub fn decompose(m: Mat) -> (f32, f32, f32) {
    (m[4], m[5], m[1].atan2(m[0]))
}
