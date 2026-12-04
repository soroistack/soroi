use crate::geom::{BBox, P, clip_line, ring_area};

// OSM draws coastline with the land on its left. Closed coastline rings are islands. Open
// chains reach the edge of the extract; they are closed along the edge of `bounds`, walking
// counterclockwise, which keeps the land inside. Works in longitude and latitude (y up).

const EPS: f64 = 1e-9;

/// Position along the box edge, counterclockwise from the bottom-left corner.
fn perimeter_pos(p: P, b: &BBox) -> f64 {
    let (w, h) = (b.max_x - b.min_x, b.max_y - b.min_y);
    let d = [
        (p[1] - b.min_y).abs(),
        (p[0] - b.max_x).abs(),
        (p[1] - b.max_y).abs(),
        (p[0] - b.min_x).abs(),
    ];
    let edge = (0..4).min_by(|a, c| d[*a].total_cmp(&d[*c])).unwrap();
    match edge {
        0 => p[0] - b.min_x,
        1 => w + (p[1] - b.min_y),
        2 => w + h + (b.max_x - p[0]),
        _ => 2.0 * w + h + (b.max_y - p[1]),
    }
}

fn on_edge(p: P, b: &BBox) -> bool {
    (p[0] - b.min_x).abs() < EPS
        || (p[0] - b.max_x).abs() < EPS
        || (p[1] - b.min_y).abs() < EPS
        || (p[1] - b.max_y).abs() < EPS
}

/// Where the coast would reach the box edge if it kept its heading. The heading is taken
/// over the last 0.2 degrees, so a small bay at the cut does not turn it.
fn extend(tip: P, behind: impl Iterator<Item = P>, b: &BBox) -> P {
    let mut back = tip;
    for p in behind {
        back = p;
        if (p[0] - tip[0]).hypot(p[1] - tip[1]) >= 0.2 {
            break;
        }
    }
    let d = [tip[0] - back[0], tip[1] - back[1]];
    let mut t = f64::MAX;
    for axis in 0..2 {
        let (lo, hi) = if axis == 0 {
            (b.min_x, b.max_x)
        } else {
            (b.min_y, b.max_y)
        };
        if d[axis] > 0.0 {
            t = t.min((hi - tip[axis]) / d[axis]);
        } else if d[axis] < 0.0 {
            t = t.min((lo - tip[axis]) / d[axis]);
        }
    }
    if t == f64::MAX {
        return to_edge(tip, b);
    }
    [tip[0] + t * d[0], tip[1] + t * d[1]]
}

/// The nearest point on the box edge.
fn to_edge(p: P, b: &BBox) -> P {
    let options = [
        ([p[0], b.min_y], (p[1] - b.min_y).abs()),
        ([b.max_x, p[1]], (p[0] - b.max_x).abs()),
        ([p[0], b.max_y], (p[1] - b.max_y).abs()),
        ([b.min_x, p[1]], (p[0] - b.min_x).abs()),
    ];
    options.iter().min_by(|a, c| a.1.total_cmp(&c.1)).unwrap().0
}

pub struct Coast {
    /// Land rings, counterclockwise in longitude and latitude.
    pub land: Vec<Vec<P>>,
    /// Sea fully enclosed by coastline, such as a closed lagoon.
    pub sea: Vec<Vec<P>>,
}

pub fn build(closed: Vec<Vec<P>>, open: Vec<Vec<P>>, b: BBox) -> Coast {
    let mut land = Vec::new();
    let mut sea = Vec::new();
    for mut ring in closed {
        ring.pop();
        if ring_area(&ring) >= 0.0 {
            land.push(ring);
        } else {
            sea.push(ring);
        }
    }

    let mut pieces: Vec<Vec<P>> = Vec::new();
    for chain in open {
        for mut piece in clip_line(&chain, &b) {
            let start = piece[0];
            if !on_edge(start, &b) {
                let edge = extend(start, piece.iter().skip(1).copied(), &b);
                piece.insert(0, edge);
            }
            let end = *piece.last().unwrap();
            if !on_edge(end, &b) {
                let edge = extend(end, piece.iter().rev().skip(1).copied(), &b);
                piece.push(edge);
            }
            pieces.push(piece);
        }
    }

    let (w, h) = (b.max_x - b.min_x, b.max_y - b.min_y);
    let perimeter = 2.0 * (w + h);
    let corners = [
        (0.0, [b.min_x, b.min_y]),
        (w, [b.max_x, b.min_y]),
        (w + h, [b.max_x, b.max_y]),
        (2.0 * w + h, [b.min_x, b.max_y]),
    ];
    let starts: Vec<f64> = pieces.iter().map(|p| perimeter_pos(p[0], &b)).collect();
    let mut used = vec![false; pieces.len()];
    for first in 0..pieces.len() {
        if used[first] {
            continue;
        }
        used[first] = true;
        let mut ring = pieces[first].clone();
        let mut current = first;
        for _ in 0..=pieces.len() {
            let end = perimeter_pos(*pieces[current].last().unwrap(), &b);
            let next = (0..pieces.len())
                .filter(|&j| j == first || !used[j])
                .min_by(|&a, &c| {
                    let da = (starts[a] - end).rem_euclid(perimeter);
                    let dc = (starts[c] - end).rem_euclid(perimeter);
                    da.total_cmp(&dc)
                })
                .unwrap();
            let gap = (starts[next] - end).rem_euclid(perimeter);
            let mut passed: Vec<(f64, P)> = corners
                .iter()
                .map(|(t, p)| ((t - end).rem_euclid(perimeter), *p))
                .filter(|(d, _)| *d > 0.0 && *d < gap)
                .collect();
            passed.sort_by(|a, c| a.0.total_cmp(&c.0));
            ring.extend(passed.into_iter().map(|(_, p)| p));
            if next == first {
                break;
            }
            used[next] = true;
            ring.extend_from_slice(&pieces[next]);
            current = next;
        }
        land.push(ring);
    }
    Coast { land, sea }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closes_a_chain_on_the_land_side() {
        let b = BBox {
            min_x: 0.0,
            min_y: 0.0,
            max_x: 10.0,
            max_y: 10.0,
        };
        // Northward line with land on its left, the west half.
        let coast = build(vec![], vec![vec![[5.0, -1.0], [5.0, 11.0]]], b);
        assert_eq!(coast.land.len(), 1);
        let area = ring_area(&coast.land[0]);
        assert!((area - 50.0).abs() < 1e-6, "area {area}");
        assert!(coast.land[0].iter().all(|p| p[0] <= 5.0));
    }

    #[test]
    fn extends_a_chain_along_its_heading() {
        // The end sits near the top edge but the coast heads south, so it must close downward.
        let b = BBox {
            min_x: 0.0,
            min_y: 0.0,
            max_x: 10.0,
            max_y: 10.0,
        };
        let coast = build(
            vec![],
            vec![vec![[5.0, -1.0], [5.0, 9.0], [5.0, 9.5], [4.0, 8.0]]],
            b,
        );
        assert!(coast.land[0].iter().any(|p| p[1] == 0.0 && p[0] < 4.0));
    }

    #[test]
    fn extends_a_chain_that_stops_inside_the_box() {
        let b = BBox {
            min_x: 0.0,
            min_y: 0.0,
            max_x: 10.0,
            max_y: 10.0,
        };
        let coast = build(vec![], vec![vec![[5.0, 2.0], [5.0, 8.0]]], b);
        assert!((ring_area(&coast.land[0]) - 50.0).abs() < 1e-6);
    }
}
