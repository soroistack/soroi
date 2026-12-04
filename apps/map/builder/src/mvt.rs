use crate::features::Value;
use std::collections::HashMap;

// Mapbox Vector Tile 2.1 encoder. Geometry comes in tile units (0..4096, y down), already
// clipped, simplified and with outer rings of positive area.

pub const EXTENT: i64 = 4096;

pub enum TileGeom {
    Point(Vec<[i64; 2]>),
    Lines(Vec<Vec<[i64; 2]>>),
    Polygon(Vec<Vec<[i64; 2]>>),
}

fn varint(buf: &mut Vec<u8>, mut v: u64) {
    while v >= 0x80 {
        buf.push((v as u8) | 0x80);
        v >>= 7;
    }
    buf.push(v as u8);
}

fn key(buf: &mut Vec<u8>, field: u32, wire: u32) {
    varint(buf, u64::from((field << 3) | wire));
}

fn bytes(buf: &mut Vec<u8>, field: u32, data: &[u8]) {
    key(buf, field, 2);
    varint(buf, data.len() as u64);
    buf.extend_from_slice(data);
}

fn zigzag(v: i64) -> u64 {
    ((v << 1) ^ (v >> 63)) as u64
}

fn command(id: u32, count: usize) -> u32 {
    (id & 7) | ((count as u32) << 3)
}

fn geometry(geom: &TileGeom) -> (u64, Vec<u32>) {
    let mut out = Vec::new();
    let mut cursor = [0i64, 0i64];
    let mut point = |out: &mut Vec<u32>, p: [i64; 2]| {
        out.push(zigzag(p[0] - cursor[0]) as u32);
        out.push(zigzag(p[1] - cursor[1]) as u32);
        cursor = p;
    };
    match geom {
        TileGeom::Point(points) => {
            out.push(command(1, points.len()));
            for p in points {
                point(&mut out, *p);
            }
            (1, out)
        }
        TileGeom::Lines(lines) => {
            for line in lines {
                out.push(command(1, 1));
                point(&mut out, line[0]);
                out.push(command(2, line.len() - 1));
                for p in &line[1..] {
                    point(&mut out, *p);
                }
            }
            (2, out)
        }
        TileGeom::Polygon(rings) => {
            for ring in rings {
                out.push(command(1, 1));
                point(&mut out, ring[0]);
                out.push(command(2, ring.len() - 1));
                for p in &ring[1..] {
                    point(&mut out, *p);
                }
                out.push(command(7, 1));
            }
            (3, out)
        }
    }
}

#[derive(Default)]
pub struct Layer {
    keys: Vec<&'static str>,
    key_index: HashMap<&'static str, u32>,
    values: Vec<Vec<u8>>,
    value_index: HashMap<Vec<u8>, u32>,
    features: Vec<u8>,
}

fn encode_value(v: &Value) -> Vec<u8> {
    let mut buf = Vec::new();
    match v {
        Value::Str(s) => bytes(&mut buf, 1, s.as_bytes()),
        Value::Int(i) => {
            key(&mut buf, 4, 0);
            varint(&mut buf, *i as u64);
        }
    }
    buf
}

impl Layer {
    pub fn add(&mut self, props: &[(&'static str, Value)], geom: &TileGeom) {
        let mut tags = Vec::with_capacity(props.len() * 2);
        for (k, v) in props {
            let next = self.keys.len() as u32;
            let ki = *self.key_index.entry(k).or_insert_with(|| {
                self.keys.push(k);
                next
            });
            let encoded = encode_value(v);
            let next = self.values.len() as u32;
            let vi = match self.value_index.get(&encoded) {
                Some(i) => *i,
                None => {
                    self.values.push(encoded.clone());
                    self.value_index.insert(encoded, next);
                    next
                }
            };
            tags.push(ki);
            tags.push(vi);
        }
        let (kind, commands) = geometry(geom);
        let mut feature = Vec::new();
        let mut packed = Vec::new();
        for t in tags {
            varint(&mut packed, u64::from(t));
        }
        bytes(&mut feature, 2, &packed);
        key(&mut feature, 3, 0);
        varint(&mut feature, kind);
        packed.clear();
        for c in commands {
            varint(&mut packed, u64::from(c));
        }
        bytes(&mut feature, 4, &packed);
        bytes(&mut self.features, 2, &feature);
    }

    pub fn is_empty(&self) -> bool {
        self.features.is_empty()
    }

    fn encode(&self, name: &str) -> Vec<u8> {
        let mut buf = Vec::new();
        key(&mut buf, 15, 0);
        varint(&mut buf, 2);
        bytes(&mut buf, 1, name.as_bytes());
        buf.extend_from_slice(&self.features);
        for k in &self.keys {
            bytes(&mut buf, 3, k.as_bytes());
        }
        for v in &self.values {
            bytes(&mut buf, 4, v);
        }
        key(&mut buf, 5, 0);
        varint(&mut buf, EXTENT as u64);
        buf
    }
}

pub fn encode_tile(layers: &[(&str, Layer)]) -> Vec<u8> {
    let mut buf = Vec::new();
    for (name, layer) in layers {
        if !layer.is_empty() {
            bytes(&mut buf, 3, &layer.encode(name));
        }
    }
    buf
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_a_point_like_the_spec_example() {
        // Spec example: a point at (25, 17) is [9, 50, 34].
        let (_, commands) = geometry(&TileGeom::Point(vec![[25, 17]]));
        assert_eq!(commands, vec![9, 50, 34]);
    }

    #[test]
    fn encodes_a_line_like_the_spec_example() {
        let (_, commands) = geometry(&TileGeom::Lines(vec![vec![[2, 2], [2, 10], [10, 10]]]));
        assert_eq!(commands, vec![9, 4, 4, 18, 0, 16, 16, 0]);
    }
}
