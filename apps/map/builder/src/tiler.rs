use crate::features::Feature;
use crate::geom::{BBox, Geom, P, clip_line, clip_ring, ring_area};
use crate::mvt::{EXTENT, Layer, TileGeom, encode_tile};
use flate2::Compression;
use flate2::write::GzEncoder;
use rayon::prelude::*;
use std::io::Write;
use std::sync::Arc;

// Cuts features into a z0..max_zoom tile pyramid. Each tile clips its features from the parent
// tile, so a long coastline is cut down step by step instead of once per tile.

/// Layers in drawing order, bottom first.
const LAYERS: [&str; 15] = [
    "coverage",
    "earth",
    "water",
    "landcover",
    "landuse",
    "park",
    "waterway",
    "boundary",
    "building",
    "transportation",
    "transportation_name",
    "water_name",
    "place",
    "housenumber",
    "poi",
];

/// Extra margin around each tile, in tile units, so lines and outlines join without seams.
const BUFFER: f64 = 64.0;

#[derive(Clone)]
struct Entry {
    feature: u32,
    geom: Arc<Geom>,
    bbox: BBox,
}

pub struct Tile {
    pub z: u8,
    pub x: u32,
    pub y: u32,
    pub data: Vec<u8>,
}

fn tile_box(z: u8, x: u32, y: u32, buffer: f64) -> BBox {
    let size = 1.0 / f64::from(1u32 << z);
    let pad = size * buffer / EXTENT as f64;
    BBox {
        min_x: f64::from(x) * size - pad,
        min_y: f64::from(y) * size - pad,
        max_x: f64::from(x + 1) * size + pad,
        max_y: f64::from(y + 1) * size + pad,
    }
}

fn clip(geom: &Geom, b: &BBox) -> Option<Geom> {
    match geom {
        Geom::Point(p) => {
            let inside = p[0] >= b.min_x && p[0] <= b.max_x && p[1] >= b.min_y && p[1] <= b.max_y;
            inside.then_some(Geom::Point(*p))
        }
        Geom::Lines(lines) => {
            let parts: Vec<Vec<P>> = lines.iter().flat_map(|l| clip_line(l, b)).collect();
            (!parts.is_empty()).then_some(Geom::Lines(parts))
        }
        Geom::Polygon(rings) => {
            let mut out = Vec::new();
            let mut keep_holes = false;
            for ring in rings {
                let outer = ring_area(ring) > 0.0;
                if !outer && !keep_holes {
                    continue;
                }
                let clipped = clip_ring(ring, b);
                if clipped.len() >= 3 {
                    out.push(clipped);
                    if outer {
                        keep_holes = true;
                    }
                } else if outer {
                    keep_holes = false;
                }
            }
            (!out.is_empty()).then_some(Geom::Polygon(out))
        }
    }
}

fn simplify(points: &[[f64; 2]], tolerance: f64) -> Vec<[f64; 2]> {
    if points.len() < 3 || tolerance <= 0.0 {
        return points.to_vec();
    }
    let mut keep = vec![false; points.len()];
    keep[0] = true;
    keep[points.len() - 1] = true;
    let mut stack = vec![(0, points.len() - 1)];
    let t2 = tolerance * tolerance;
    while let Some((a, b)) = stack.pop() {
        let (pa, pb) = (points[a], points[b]);
        let (dx, dy) = (pb[0] - pa[0], pb[1] - pa[1]);
        let len2 = dx * dx + dy * dy;
        let mut worst = (0.0, 0);
        for (i, &p) in points.iter().enumerate().take(b).skip(a + 1) {
            let d2 = if len2 == 0.0 {
                (p[0] - pa[0]).powi(2) + (p[1] - pa[1]).powi(2)
            } else {
                let t = (((p[0] - pa[0]) * dx + (p[1] - pa[1]) * dy) / len2).clamp(0.0, 1.0);
                (p[0] - pa[0] - t * dx).powi(2) + (p[1] - pa[1] - t * dy).powi(2)
            };
            if d2 > worst.0 {
                worst = (d2, i);
            }
        }
        if worst.0 > t2 {
            keep[worst.1] = true;
            stack.push((a, worst.1));
            stack.push((worst.1, b));
        }
    }
    points
        .iter()
        .zip(keep)
        .filter(|(_, k)| *k)
        .map(|(p, _)| *p)
        .collect()
}

fn quantize(points: &[[f64; 2]]) -> Vec<[i64; 2]> {
    let mut out: Vec<[i64; 2]> = Vec::with_capacity(points.len());
    for p in points {
        let q = [p[0].round() as i64, p[1].round() as i64];
        if out.last() != Some(&q) {
            out.push(q);
        }
    }
    out
}

fn int_area(ring: &[[i64; 2]]) -> i64 {
    let n = ring.len();
    let mut sum = 0;
    for i in 0..n {
        let (a, b) = (ring[i], ring[(i + 1) % n]);
        sum += a[0] * b[1] - b[0] * a[1];
    }
    sum / 2
}

/// Moves a feature into tile units and drops what is too small to see.
fn to_tile(geom: &Geom, z: u8, x: u32, y: u32, max_zoom: u8) -> Option<TileGeom> {
    let scale = f64::from(1u32 << z);
    let local = |p: &P| {
        [
            (p[0] * scale - f64::from(x)) * EXTENT as f64,
            (p[1] * scale - f64::from(y)) * EXTENT as f64,
        ]
    };
    let tolerance = if z < max_zoom { 4.0 } else { 0.5 };
    let min_area = if z < max_zoom { 64 } else { 4 };
    match geom {
        Geom::Point(p) => {
            let q = local(p);
            let inside = (0.0..EXTENT as f64).contains(&q[0]) && (0.0..EXTENT as f64).contains(&q[1]);
            inside.then(|| TileGeom::Point(vec![[q[0] as i64, q[1] as i64]]))
        }
        Geom::Lines(lines) => {
            let parts: Vec<Vec<[i64; 2]>> = lines
                .iter()
                .map(|l| quantize(&simplify(&l.iter().map(local).collect::<Vec<_>>(), tolerance)))
                .filter(|l| l.len() >= 2)
                .collect();
            (!parts.is_empty()).then_some(TileGeom::Lines(parts))
        }
        Geom::Polygon(rings) => {
            let mut out = Vec::new();
            let mut keep_holes = false;
            for ring in rings {
                let outer = ring_area(ring) > 0.0;
                if !outer && !keep_holes {
                    continue;
                }
                let mut closed: Vec<[f64; 2]> = ring.iter().map(local).collect();
                closed.push(closed[0]);
                let mut q = quantize(&simplify(&closed, tolerance));
                if q.len() > 1 && q.first() == q.last() {
                    q.pop();
                }
                let area = if q.len() >= 3 { int_area(&q) } else { 0 };
                let fine = if outer {
                    area >= min_area
                } else {
                    area <= -min_area
                };
                if outer {
                    keep_holes = fine;
                }
                if fine {
                    out.push(q);
                }
            }
            (!out.is_empty()).then_some(TileGeom::Polygon(out))
        }
    }
}

fn encode(features: &[Feature], entries: &[Entry], z: u8, x: u32, y: u32, max_zoom: u8) -> Option<Vec<u8>> {
    let mut layers: Vec<(&str, Layer)> = LAYERS.iter().map(|name| (*name, Layer::default())).collect();
    for entry in entries {
        let feature = &features[entry.feature as usize];
        if feature.min_zoom > z {
            continue;
        }
        let Some(geom) = to_tile(&entry.geom, z, x, y, max_zoom) else {
            continue;
        };
        let index = LAYERS
            .iter()
            .position(|l| *l == feature.layer)
            .expect("known layer");
        layers[index].1.add(&feature.props, &geom);
    }
    let raw = encode_tile(&layers);
    if raw.is_empty() {
        return None;
    }
    let mut gz = GzEncoder::new(Vec::new(), Compression::default());
    gz.write_all(&raw).ok()?;
    gz.finish().ok()
}

fn split(entries: &[Entry], b: &BBox) -> Vec<Entry> {
    entries
        .iter()
        .filter(|e| e.bbox.intersects(b))
        .filter_map(|e| {
            if b.contains(&e.bbox) {
                return Some(e.clone());
            }
            let geom = clip(&e.geom, b)?;
            let bbox = crate::geom::bbox_of(&geom);
            Some(Entry {
                feature: e.feature,
                geom: Arc::new(geom),
                bbox,
            })
        })
        .collect()
}

fn tile(features: &[Feature], z: u8, x: u32, y: u32, entries: Vec<Entry>, max_zoom: u8) -> Vec<Tile> {
    let mut out = Vec::new();
    if let Some(data) = encode(features, &entries, z, x, y, max_zoom) {
        out.push(Tile { z, x, y, data });
    }
    if z == max_zoom {
        return out;
    }
    let children: Vec<(u32, u32, Vec<Entry>)> = [(0, 0), (1, 0), (0, 1), (1, 1)]
        .into_par_iter()
        .map(|(dx, dy)| {
            let (cx, cy) = (x * 2 + dx, y * 2 + dy);
            (cx, cy, split(&entries, &tile_box(z + 1, cx, cy, BUFFER)))
        })
        .filter(|(_, _, e)| !e.is_empty())
        .collect();
    drop(entries);
    let nested: Vec<Vec<Tile>> = children
        .into_par_iter()
        .map(|(cx, cy, e)| tile(features, z + 1, cx, cy, e, max_zoom))
        .collect();
    out.extend(nested.into_iter().flatten());
    out
}

/// Takes the geometry out of each feature, so it is held once.
pub fn build(features: &mut [Feature], max_zoom: u8) -> Vec<Tile> {
    let entries = features
        .iter_mut()
        .enumerate()
        .map(|(i, f)| {
            let geom = std::mem::replace(&mut f.geom, Geom::Lines(Vec::new()));
            Entry {
                feature: i as u32,
                geom: Arc::new(geom),
                bbox: f.bbox,
            }
        })
        .collect();
    tile(features, 0, 0, 0, entries, max_zoom)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn simplify_drops_points_on_a_straight_line() {
        let line = [[0.0, 0.0], [1.0, 0.01], [2.0, 0.0], [3.0, 5.0]];
        assert_eq!(simplify(&line, 0.5).len(), 3);
    }

    #[test]
    fn tile_box_has_a_buffer() {
        let b = tile_box(1, 1, 0, 64.0);
        assert!(b.min_x < 0.5 && b.max_x > 1.0);
    }
}
