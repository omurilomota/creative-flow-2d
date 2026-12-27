//! Serialização/deserialização de arquivos `.cflow.json`.
//!
//! Espelha a lógica do TypeScript (`src/model/serialize.ts`): leitura e escrita
//! do `Doc` com normalização defensiva (ignorar lixo, quebrar ciclos de
//! parentesco, regenerar ids duplicados, descartar chaves fora da duração,
//! clamp nos `LIMITS`, desvincular layers de ossos ausentes).

use std::collections::{BTreeMap, HashMap, HashSet};

use crate::document::uid;
use crate::model::*;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/* -------------------------------------------------------------------------- */
/* Constantes de formato                                                    */
/* -------------------------------------------------------------------------- */

/// Identificador do formato de ficheiro de projeto.
pub const PROJECT_FORMAT: &str = "creativeflow2d";

/// Versão atual do esquema de projeto.
pub const PROJECT_FORMAT_VERSION: i32 = 1;

/* -------------------------------------------------------------------------- */
/* Estruturas do ficheiro de projeto                                        */
/* -------------------------------------------------------------------------- */

/// Imagem raster guardada num ficheiro de projeto.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedRaster {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub png: String,
}

/// Ficheiro de projeto completo (`.cflow.json`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectFile {
    pub format: String,
    pub format_version: i32,
    pub saved_at: String,
    pub doc: Doc,
    pub rasters: HashMap<String, SavedRaster>,
}

/* -------------------------------------------------------------------------- */
/* Leitura / escrita do `Doc`                                               */
/* -------------------------------------------------------------------------- */

/// Serializa um `Doc` para uma string JSON (formato `.cflow.json`, camelCase).
pub fn serialize_doc(doc: &Doc) -> String {
    let mut root = Map::new();
    root.insert("version".to_string(), Value::from(doc.version));
    root.insert("name".to_string(), Value::String(doc.name.clone()));
    root.insert("width".to_string(), Value::from(doc.width));
    root.insert("height".to_string(), Value::from(doc.height));

    let mut layers_arr = Vec::with_capacity(doc.layers.len());
    for layer in &doc.layers {
        let mut m = Map::new();
        m.insert("id".to_string(), Value::String(layer.id.clone()));
        m.insert("name".to_string(), Value::String(layer.name.clone()));
        m.insert("visible".to_string(), Value::Bool(layer.visible));
        m.insert("locked".to_string(), Value::Bool(layer.locked));
        m.insert("isPart".to_string(), Value::Bool(layer.is_part));
        m.insert(
            "boneId".to_string(),
            match &layer.bone_id {
                Some(id) => Value::String(id.clone()),
                None => Value::Null,
            },
        );
        m.insert(
            "pivot".to_string(),
            match &layer.pivot {
                Some(p) => {
                    let mut pm = Map::new();
                    pm.insert("x".to_string(), Value::from(p.x));
                    pm.insert("y".to_string(), Value::from(p.y));
                    Value::Object(pm)
                }
                None => Value::Null,
            },
        );
        m.insert(
            "image".to_string(),
            match &layer.image {
                Some(id) => Value::String(id.clone()),
                None => Value::Null,
            },
        );
        let mut cels_map = Map::new();
        for (frame, raster) in &layer.cels {
            cels_map.insert(frame.clone(), Value::String(raster.clone()));
        }
        m.insert("cels".to_string(), Value::Object(cels_map));
        layers_arr.push(Value::Object(m));
    }
    root.insert("layers".to_string(), Value::Array(layers_arr));

    let mut bones_arr = Vec::with_capacity(doc.bones.len());
    for bone in &doc.bones {
        let mut m = Map::new();
        m.insert("id".to_string(), Value::String(bone.id.clone()));
        m.insert("name".to_string(), Value::String(bone.name.clone()));
        m.insert(
            "parentId".to_string(),
            match &bone.parent_id {
                Some(id) => Value::String(id.clone()),
                None => Value::Null,
            },
        );
        m.insert("x".to_string(), Value::from(bone.x));
        m.insert("y".to_string(), Value::from(bone.y));
        m.insert("rotation".to_string(), Value::from(bone.rotation));
        m.insert("length".to_string(), Value::from(bone.length));
        bones_arr.push(Value::Object(m));
    }
    root.insert("bones".to_string(), Value::Array(bones_arr));

    let mut anim = Map::new();
    anim.insert("fps".to_string(), Value::from(doc.anim.fps));
    anim.insert("duration".to_string(), Value::from(doc.anim.duration));
    anim.insert("loop".to_string(), Value::Bool(doc.anim.loop_));

    let mut tracks_arr = Vec::with_capacity(doc.anim.tracks.len());
    for track in &doc.anim.tracks {
        let mut tm = Map::new();
        tm.insert("boneId".to_string(), Value::String(track.bone_id.clone()));
        let mut keys_arr = Vec::with_capacity(track.keys.len());
        for key in &track.keys {
            let mut km = Map::new();
            km.insert("frame".to_string(), Value::from(key.frame));
            km.insert("dx".to_string(), Value::from(key.pose.dx));
            km.insert("dy".to_string(), Value::from(key.pose.dy));
            km.insert("rotation".to_string(), Value::from(key.pose.rotation));
            km.insert("scaleX".to_string(), Value::from(key.pose.scale_x));
            km.insert("scaleY".to_string(), Value::from(key.pose.scale_y));
            km.insert("easing".to_string(), Value::String(key.easing.as_str().to_string()));
            keys_arr.push(Value::Object(km));
        }
        tm.insert("keys".to_string(), Value::Array(keys_arr));
        tracks_arr.push(Value::Object(tm));
    }
    anim.insert("tracks".to_string(), Value::Array(tracks_arr));

    let mut clips_arr = Vec::with_capacity(doc.anim.clips.len());
    for clip in &doc.anim.clips {
        let mut cm = Map::new();
        cm.insert("name".to_string(), Value::String(clip.name.clone()));
        cm.insert("startFrame".to_string(), Value::from(clip.start_frame));
        cm.insert("endFrame".to_string(), Value::from(clip.end_frame));
        cm.insert("loop".to_string(), Value::Bool(clip.loop_));
        clips_arr.push(Value::Object(cm));
    }
    anim.insert("clips".to_string(), Value::Array(clips_arr));

    root.insert("anim".to_string(), Value::Object(anim));

    serde_json::to_string(&Value::Object(root)).unwrap()
}

/// Deserializa um `Doc` a partir de JSON, com normalização defensiva.
pub fn deserialize_doc(raw: &str) -> Option<Doc> {
    let raw: Value = serde_json::from_str(raw).ok()?;
    normalize_doc(raw)
}

/// Normalização defensiva de um `Doc` cru (espelho de `normalizeDoc` do TS).
pub fn normalize_doc(raw: Value) -> Option<Doc> {
    if !raw.is_object() {
        return None;
    }

    // Dimensões do canvas: obrigatórias, finitas e positivas.
    let width = num(raw.get("width"), f64::NAN);
    let height = num(raw.get("height"), f64::NAN);
    if !width.is_finite() || !height.is_finite() {
        return None;
    }
    let mut width = width.round() as i32;
    let mut height = height.round() as i32;
    if width <= 0 || height <= 0 {
        return None;
    }
    width = width.clamp(LIMITS.min_size, LIMITS.max_size);
    height = height.clamp(LIMITS.min_size, LIMITS.max_size);

    let mut used_ids: HashSet<String> = HashSet::new();

    // --- Layers -----------------------------------------------------------
    let mut layers: Vec<Layer> = Vec::new();
    if let Some(raw_layers) = raw.get("layers").and_then(|v| v.as_array()) {
        for item in raw_layers {
            if !item.is_object() {
                continue;
            }
            // Ignora entradas que não são layer-like (sem id e sem name).
            if !item.get("id").is_string() && !item.get("name").is_string() {
                continue;
            }

            let pivot = item
                .get("pivot")
                .and_then(|v| v.as_object())
                .map(|p| Vec2 {
                    x: num(p.get("x"), 0.0) as f32,
                    y: num(p.get("y"), 0.0) as f32,
                });

            let mut cels: HashMap<String, RasterId> = HashMap::new();
            if let Some(cels_obj) = item.get("cels").and_then(|v| v.as_object()) {
                for (k, v) in cels_obj {
                    if let Ok(f) = k.parse::<f64>() {
                        if f.is_finite() && f >= 0.0 {
                            let frame = f.round() as i32;
                            if let Some(raster) = v.as_str() {
                                cels.insert(frame.to_string(), raster.to_string());
                            }
                        }
                    }
                }
            }

            layers.push(Layer {
                id: fresh_id(
                    "l",
                    item.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                    &mut used_ids,
                ),
                name: str(item.get("name"), "Camada").chars().take(60).collect(),
                visible: item.get("visible").and_then(|v| v.as_bool()).unwrap_or(true),
                locked: item.get("locked").and_then(|v| v.as_bool()).unwrap_or(false),
                is_part: item.get("isPart").and_then(|v| v.as_bool()).unwrap_or(false),
                bone_id: item
                    .get("boneId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string()),
                pivot,
                image: item.get("image").and_then(|v| v.as_str()).map(|s| s.to_string()),
                cels,
            });
        }
    }

    // --- Bones ------------------------------------------------------------
    let mut bones: Vec<Bone> = Vec::new();
    if let Some(raw_bones) = raw.get("bones").and_then(|v| v.as_array()) {
        for item in raw_bones {
            if !item.is_object() {
                continue;
            }
            let length = num(item.get("length"), 80.0)
                .clamp(4.0, LIMITS.max_size as f64) as f32;
            bones.push(Bone {
                id: fresh_id(
                    "b",
                    item.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                    &mut used_ids,
                ),
                name: str(item.get("name"), "Osso").chars().take(60).collect(),
                parent_id: item
                    .get("parentId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string()),
                x: num(item.get("x"), 0.0) as f32,
                y: num(item.get("y"), 0.0) as f32,
                rotation: num(item.get("rotation"), 0.0) as f32,
                length,
            });
        }
    }

    let bone_ids: HashSet<String> = bones.iter().map(|b| b.id.clone()).collect();

    // Remove pais pendentes (osso de referência não existe).
    for bone in &mut bones {
        if let Some(pid) = bone.parent_id.as_deref() {
            if !bone_ids.contains(pid) {
                bone.parent_id = None;
            }
        }
    }

    // Quebra ciclos de parentesco.
    let mut is_cyclic = vec![false; bones.len()];
    for (i, bone) in bones.iter().enumerate() {
        let mut seen = HashSet::new();
        let mut cur_id = bone.id.clone();
        let mut guard = 0u32;
        loop {
            if !seen.insert(cur_id.clone()) {
                is_cyclic[i] = true;
                break;
            }
            let next = bones
                .iter()
                .find(|b| b.id == cur_id)
                .and_then(|b| b.parent_id.clone());
            match next {
                Some(pid) => cur_id = pid,
                None => break,
            }
            guard += 1;
            if guard > 10_000 {
                break;
            }
        }
    }
    for (i, bone) in bones.iter_mut().enumerate() {
        if is_cyclic[i] {
            bone.parent_id = None;
        }
    }

    // Layers bound a ossos ausentes são desvinculadas.
    for layer in &mut layers {
        if let Some(bid) = layer.bone_id.as_deref() {
            if !bone_ids.contains(bid) {
                layer.bone_id = None;
            }
        }
    }

    // --- Anim -------------------------------------------------------------
    let empty_map = Map::new();
    let raw_anim = raw
        .get("anim")
        .and_then(|v| v.as_object())
        .unwrap_or(&empty_map);

    let mut duration = num(raw_anim.get("duration"), 24.0).round() as i32;
    duration = duration.clamp(LIMITS.min_duration, LIMITS.max_duration);
    let max_frame = duration - 1;

    let mut fps = num(raw_anim.get("fps"), 12.0).round() as i32;
    fps = fps.clamp(LIMITS.min_fps, LIMITS.max_fps);

    let loop_ = raw_anim.get("loop").and_then(|v| v.as_bool()).unwrap_or(true);

    let mut tracks: Vec<Track> = Vec::new();
    if let Some(raw_tracks) = raw_anim.get("tracks").and_then(|v| v.as_array()) {
        for item in raw_tracks {
            if !item.is_object() {
                continue;
            }
            let bone_id = match item.get("boneId").and_then(|v| v.as_str()) {
                Some(b) if bone_ids.contains(b) => b.to_string(),
                _ => continue,
            };
            let mut by_frame: BTreeMap<i32, Key> = BTreeMap::new();
            if let Some(keys) = item.get("keys").and_then(|v| v.as_array()) {
                for k in keys {
                    if !k.is_object() {
                        continue;
                    }
                    let f_raw = num(k.get("frame"), f64::NAN);
                    if !f_raw.is_finite() {
                        continue;
                    }
                    let f = f_raw.round() as i32;
                    if f < 0 || f > max_frame {
                        continue;
                    }
                    let easing = Easing::from_str(
                        k.get("easing").and_then(|v| v.as_str()).unwrap_or("linear"),
                    )
                    .unwrap_or(Easing::Linear);
                    by_frame.insert(
                        f,
                        Key {
                            frame: f,
                            easing,
                            pose: Pose {
                                dx: num(k.get("dx"), 0.0) as f32,
                                dy: num(k.get("dy"), 0.0) as f32,
                                rotation: num(k.get("rotation"), 0.0) as f32,
                                scale_x: num(k.get("scaleX"), 1.0) as f32,
                                scale_y: num(k.get("scaleY"), 1.0) as f32,
                            },
                        },
                    );
                }
            }
            if !by_frame.is_empty() {
                tracks.push(Track {
                    bone_id,
                    keys: by_frame.into_values().collect(),
                });
            }
        }
    }

    let clips = normalize_clips(raw_anim.get("clips"), duration);

    Some(Doc {
        version: DOC_VERSION,
        name: str(raw.get("name"), "Sem título").chars().take(60).collect(),
        width,
        height,
        layers,
        bones,
        anim: AnimSettings {
            fps,
            duration,
            loop_: loop_,
            tracks,
            clips,
        },
    })
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/// Retorna um número finito ou o `fallback`.
pub fn num(v: Option<&Value>, fallback: f64) -> f64 {
    v.and_then(|v| v.as_f64()).filter(|n| n.is_finite()).unwrap_or(fallback)
}

/// Retorna uma string ou o `fallback`.
pub fn str(v: Option<&Value>, fallback: &str) -> String {
    v.and_then(|v| v.as_str()).unwrap_or(fallback).to_string()
}

/// Gera um id único ou reusa o `candidate` quando válido e não duplicado.
/// `used_ids` deve ser o mesmo conjunto partilhado por layers e bones.
pub fn fresh_id(prefix: &str, candidate: &str, used_ids: &mut HashSet<String>) -> String {
    if !candidate.is_empty() && !used_ids.contains(candidate) {
        used_ids.insert(candidate.to_string());
        return candidate.to_string();
    }
    let id = uid(prefix);
    used_ids.insert(id.clone());
    id
}

/// Valida, clampa e ordena uma lista bruta de clips (frames clamp à duração).
fn normalize_clip(raw: &Value, max_frame: i32) -> Option<AnimationClip> {
    if !raw.is_object() || raw.is_array() {
        return None;
    }
    let start = raw.get("startFrame").and_then(|v| v.as_i64())? as i32;
    let end = raw.get("endFrame").and_then(|v| v.as_i64())? as i32;
    let hi = max_frame.max(0);
    let mut s = start.clamp(0, hi);
    let mut e = end.clamp(0, hi);
    if s > e {
        std::mem::swap(&mut s, &mut e);
    }
    let raw_name = raw.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
    let name: String = raw_name.chars().take(60).collect();
    let name = if name.is_empty() {
        "Clipe".to_string()
    } else {
        name
    };
    let loop_ = raw.get("loop").and_then(|v| v.as_bool()).unwrap_or(false);
    Some(AnimationClip {
        name,
        start_frame: s,
        end_frame: e,
        loop_: loop_,
    })
}

fn normalize_clips(raw: &Value, duration: i32) -> Vec<AnimationClip> {
    if !raw.is_array() {
        return Vec::new();
    }
    let max_frame = (duration - 1).max(0);
    let mut out: Vec<AnimationClip> = Vec::new();
    for item in raw.as_array().unwrap() {
        if let Some(clip) = normalize_clip(item, max_frame) {
            out.push(clip);
        }
    }
    out.sort_by(|a, b| {
        a.start_frame
            .cmp(&b.start_frame)
            .then(a.end_frame.cmp(&b.end_frame))
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn round_trip_preserves_valid_doc() {
        let doc = Doc {
            version: DOC_VERSION,
            name: "Teste".to_string(),
            width: 640,
            height: 480,
            layers: vec![Layer {
                id: "l_1".to_string(),
                name: "Camada 1".to_string(),
                visible: true,
                locked: false,
                is_part: false,
                bone_id: None,
                pivot: Some(Vec2 { x: 10.0, y: 20.0 }),
                image: Some("r1".to_string()),
                cels: HashMap::from([("0".to_string(), "r2".to_string())]),
            }],
            bones: vec![Bone {
                id: "b_1".to_string(),
                name: "Osso 1".to_string(),
                parent_id: None,
                x: 0.0,
                y: 0.0,
                rotation: 0.0,
                length: 80.0,
            }],
            anim: AnimSettings {
                fps: 12,
                duration: 24,
                loop_: true,
                tracks: vec![],
                clips: vec![],
            },
        };
        let json = serialize_doc(&doc);
        let back = deserialize_doc(&json).expect("deve desserializar");
        assert_eq!(back.name, doc.name);
        assert_eq!(back.width, doc.width);
        assert_eq!(back.height, doc.height);
        assert_eq!(back.layers.len(), 1);
        assert_eq!(back.layers[0].image, Some("r1".to_string()));
        assert_eq!(back.layers[0].cels.get("0"), Some(&"r2".to_string()));
        assert_eq!(back.layers[0].pivot, Some(Vec2 { x: 10.0, y: 20.0 }));
        assert_eq!(back.bones.len(), 1);
    }

    #[test]
    fn defends_against_junk_and_cycles() {
        let raw = serde_json::json!({
            "width": 640,
            "height": 480,
            "layers": [
                { "id": "l_1", "name": "Camada 1" },
                { "name": "apenas nome" },
                {}, // junk: sem id e sem name -> ignorado
                { "id": "l_1", "name": "duplicado" }, // id duplicado -> regenerado
                { "id": "l_3", "boneId": "osso-inexistente" }, // desvinculado
            ],
            "bones": [
                { "id": "b_1", "name": "Osso 1", "parentId": "b_1" }, // ciclo -> pai null
                { "id": "b_2", "name": "Osso 2", "parentId": "b_9" }, // pai pendente -> null
            ],
            "anim": {
                "fps": 12,
                "duration": 24,
                "loop": true,
                "tracks": [
                    {
                        "boneId": "b_1",
                        "keys": [
                            { "frame": 0, "dx": 1, "dy": 2, "rotation": 0, "scaleX": 1, "scaleY": 1, "easing": "linear" },
                            { "frame": 999, "dx": 0, "dy": 0, "rotation": 0, "scaleX": 1, "scaleY": 1, "easing": "linear" }, // fora da duração -> descartado
                            { "frame": -1, "dx": 0, "dy": 0, "rotation": 0, "scaleX": 1, "scaleY": 1, "easing": "linear" }, // negativo -> descartado
                        ],
                    },
                    { "boneId": "osso-fantasma", "keys": [] }, // osso ausente -> ignorado
                ],
            },
        });
        let doc = deserialize_doc(serde_json::to_string(&raw).unwrap().as_str()).unwrap();

        // 4 layers válidas (o {} é ignorado; o duplicado ganha id novo)
        assert_eq!(doc.layers.len(), 4);
        // a layer sem id recebe id novo gerado
        assert!(doc.layers.iter().any(|l| l.name == "apenas nome" && l.id != "apenas nome"));
        // a layer com osso ausente fica desvinculada
        assert!(doc.layers.iter().any(|l| l.name == "l_3" && l.bone_id.is_none()));
        // ids únicos
        let ids: Vec<&str> = doc.layers.iter().map(|l| l.id.as_str()).collect();
        assert_eq!(ids.iter().collect::<std::collections::HashSet<_>>().len(), ids.len());
        // ossos: ciclo e pai pendente viram null
        assert_eq!(doc.bones.len(), 2);
        assert!(doc.bones.iter().all(|b| b.parent_id.is_none()));
        // track só do osso existente, apenas a chave dentro da duração
        assert_eq!(doc.anim.tracks.len(), 1);
        assert_eq!(doc.anim.tracks[0].keys.len(), 1);
        assert_eq!(doc.anim.tracks[0].keys[0].frame, 0);
    }

    #[test]
    fn clamps_to_limits() {
        let raw = serde_json::json!({
            "width": 99999,
            "height": 99999,
            "layers": [],
            "bones": [],
            "anim": {
                "fps": 999,
                "duration": 9999,
                "loop": true,
                "tracks": [],
                "clips": []
            }
        });
        let doc = deserialize_doc(serde_json::to_string(&raw).unwrap().as_str()).unwrap();
        assert_eq!(doc.width, LIMITS.max_size);
        assert_eq!(doc.height, LIMITS.max_size);
        assert_eq!(doc.anim.fps, LIMITS.max_fps);
        assert_eq!(doc.anim.duration, LIMITS.max_duration);
        assert_eq!(doc.anim.tracks.len(), 0);
        assert_eq!(doc.anim.clips.len(), 0);
    }

    #[test]
    fn helpers() {
        let mut used: HashSet<String> = HashSet::new();
        assert_eq!(fresh_id("l", "l_keep", &mut used), "l_keep");
        // candidato duplicado -> deve gerar um id novo e diferente
        let again = fresh_id("l", "l_keep", &mut used);
        assert_ne!(again, "l_keep");
        assert!(used.contains("l_keep"));
        assert!(used.contains(&again));
        assert_eq!(num(Some(&serde_json::json!(5.5)), 0.0), 5.5);
        assert_eq!(num(Some(&serde_json::Value::Null), 7.0), 7.0);
        assert_eq!(num(Some(&serde_json::json!("não é número")), 7.0), 7.0);
        assert_eq!(str(Some(&serde_json::json!("oi")), "padrão"), "oi");
        assert_eq!(str(None, "padrão"), "padrão");
    }
}
