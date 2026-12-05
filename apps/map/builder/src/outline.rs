use anyhow::{Context, Result};
use geo::{BooleanOps, Coord, LineString, MultiPolygon, Polygon};

// The outline of an OSM extract, from Geofabrik's .poly file (longitude and latitude).
// The region's tiles are cut to it, so the world tiles show around it without overlap.

/// Reads a .poly file: a name line, then sections of "lon lat" lines that end with END.
/// A section whose name starts with "!" is a hole.
pub fn read(path: &str) -> Result<MultiPolygon<f64>> {
    let text = std::fs::read_to_string(path).with_context(|| format!("reading {path}"))?;
    let mut lines = text.lines().skip(1);
    let mut outers: Vec<LineString<f64>> = Vec::new();
    let mut holes: Vec<LineString<f64>> = Vec::new();
    while let Some(header) = lines.next() {
        let header = header.trim();
        if header.is_empty() || header == "END" {
            continue;
        }
        let mut ring = Vec::new();
        for line in lines.by_ref() {
            let line = line.trim();
            if line == "END" {
                break;
            }
            let mut parts = line.split_whitespace().map(str::parse::<f64>);
            if let (Some(Ok(x)), Some(Ok(y))) = (parts.next(), parts.next()) {
                ring.push(Coord { x, y });
            }
        }
        if ring.len() >= 3 {
            let ring = LineString::new(ring);
            if header.starts_with('!') {
                holes.push(ring)
            } else {
                outers.push(ring)
            }
        }
    }
    let mut shape = MultiPolygon::new(outers.into_iter().map(|r| Polygon::new(r, vec![])).collect());
    if !holes.is_empty() {
        let cut = MultiPolygon::new(holes.into_iter().map(|r| Polygon::new(r, vec![])).collect());
        shape = shape.difference(&cut);
    }
    Ok(shape)
}

/// Rings of `rings` (each one outer ring, longitude and latitude) inside the outline.
/// Each result is an outer ring followed by its holes.
pub fn clip(rings: Vec<Vec<[f64; 2]>>, outline: &MultiPolygon<f64>) -> Vec<Vec<Vec<[f64; 2]>>> {
    let shape = MultiPolygon::new(
        rings
            .into_iter()
            .filter(|r| r.len() >= 3)
            .map(|r| Polygon::new(LineString::from(r), vec![]))
            .collect(),
    );
    shape
        .intersection(outline)
        .into_iter()
        .map(|polygon| {
            let (exterior, interiors) = polygon.into_inner();
            std::iter::once(exterior)
                .chain(interiors)
                .map(|ring| ring.0.into_iter().map(|c| [c.x, c.y]).collect())
                .collect()
        })
        .collect()
}

/// The outline's rings, each outer ring followed by its holes.
pub fn rings(outline: &MultiPolygon<f64>) -> Vec<Vec<Vec<[f64; 2]>>> {
    outline
        .iter()
        .map(|polygon| {
            std::iter::once(polygon.exterior())
                .chain(polygon.interiors())
                .map(|ring| ring.0.iter().map(|c| [c.x, c.y]).collect())
                .collect()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clips_a_ring_to_the_outline() {
        let path = std::env::temp_dir().join("outline-test.poly");
        std::fs::write(&path, "test\n1\n 0 0\n 2 0\n 2 2\n 0 2\nEND\nEND\n").unwrap();
        let outline = read(path.to_str().unwrap()).unwrap();
        let square = vec![[1.0, 1.0], [3.0, 1.0], [3.0, 3.0], [1.0, 3.0]];
        let parts = clip(vec![square], &outline);
        assert_eq!(parts.len(), 1);
        let xs: Vec<f64> = parts[0][0].iter().map(|p| p[0]).collect();
        assert!(xs.iter().all(|x| (1.0..=2.0).contains(x)));
    }
}
