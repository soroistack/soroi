/// A point in Web Mercator, scaled to 0..1 for the whole world, with y growing down like tiles.
pub type P = [f64; 2];

#[derive(Clone)]
pub enum Geom {
    Point(P),
    Lines(Vec<Vec<P>>),
    /// Rings in order: each outer ring (positive area) followed by its holes (negative area).
    Polygon(Vec<Vec<P>>),
}

#[derive(Clone, Copy)]
pub struct BBox {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl BBox {
    pub fn empty() -> Self {
        BBox {
            min_x: f64::MAX,
            min_y: f64::MAX,
            max_x: f64::MIN,
            max_y: f64::MIN,
        }
    }

    pub fn add(&mut self, p: P) {
        self.min_x = self.min_x.min(p[0]);
        self.min_y = self.min_y.min(p[1]);
        self.max_x = self.max_x.max(p[0]);
        self.max_y = self.max_y.max(p[1]);
    }

    pub fn intersects(&self, o: &BBox) -> bool {
        self.min_x <= o.max_x && o.min_x <= self.max_x && self.min_y <= o.max_y && o.min_y <= self.max_y
    }

    pub fn contains(&self, o: &BBox) -> bool {
        self.min_x <= o.min_x && self.min_y <= o.min_y && o.max_x <= self.max_x && o.max_y <= self.max_y
    }
}

pub fn project([lon, lat]: [f64; 2]) -> P {
    let x = (lon + 180.0) / 360.0;
    let sin = lat.to_radians().sin().clamp(-0.9999, 0.9999);
    let y = 0.5 - ((1.0 + sin) / (1.0 - sin)).ln() / (4.0 * std::f64::consts::PI);
    [x, y]
}

/// Signed area by the surveyor's formula. Positive for outer rings in tile coordinates.
pub fn ring_area(ring: &[P]) -> f64 {
    let n = ring.len();
    if n < 3 {
        return 0.0;
    }
    let mut sum = 0.0;
    for i in 0..n {
        let a = ring[i];
        let b = ring[(i + 1) % n];
        sum += a[0] * b[1] - b[0] * a[1];
    }
    sum / 2.0
}

pub fn bbox_of(geom: &Geom) -> BBox {
    let mut b = BBox::empty();
    match geom {
        Geom::Point(p) => b.add(*p),
        Geom::Lines(parts) | Geom::Polygon(parts) => {
            for part in parts {
                for p in part {
                    b.add(*p);
                }
            }
        }
    }
    b
}

/// Area-weighted centre of a ring, for labels and house numbers on outlines.
pub fn centroid(ring: &[P]) -> P {
    let area = ring_area(ring);
    if area.abs() < 1e-30 {
        return ring[0];
    }
    let (mut cx, mut cy) = (0.0, 0.0);
    let n = ring.len();
    for i in 0..n {
        let a = ring[i];
        let b = ring[(i + 1) % n];
        let cross = a[0] * b[1] - b[0] * a[1];
        cx += (a[0] + b[0]) * cross;
        cy += (a[1] + b[1]) * cross;
    }
    [cx / (6.0 * area), cy / (6.0 * area)]
}

pub fn point_in_ring(p: P, ring: &[P]) -> bool {
    let mut inside = false;
    let n = ring.len();
    let mut j = n - 1;
    for i in 0..n {
        let (a, b) = (ring[i], ring[j]);
        if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] {
            inside = !inside;
        }
        j = i;
    }
    inside
}

/// Clips a ring to a box (Sutherland-Hodgman). Keeps the ring's direction.
pub fn clip_ring(ring: &[P], b: &BBox) -> Vec<P> {
    let mut out: Vec<P> = ring.to_vec();
    for edge in 0..4 {
        if out.is_empty() {
            break;
        }
        let inside = |p: P| match edge {
            0 => p[0] >= b.min_x,
            1 => p[0] <= b.max_x,
            2 => p[1] >= b.min_y,
            _ => p[1] <= b.max_y,
        };
        let cross = |a: P, c: P| -> P {
            match edge {
                0 | 1 => {
                    let x = if edge == 0 { b.min_x } else { b.max_x };
                    let t = (x - a[0]) / (c[0] - a[0]);
                    [x, a[1] + t * (c[1] - a[1])]
                }
                _ => {
                    let y = if edge == 2 { b.min_y } else { b.max_y };
                    let t = (y - a[1]) / (c[1] - a[1]);
                    [a[0] + t * (c[0] - a[0]), y]
                }
            }
        };
        let input = std::mem::take(&mut out);
        let n = input.len();
        for i in 0..n {
            let cur = input[i];
            let prev = input[(i + n - 1) % n];
            match (inside(prev), inside(cur)) {
                (true, true) => out.push(cur),
                (true, false) => out.push(cross(prev, cur)),
                (false, true) => {
                    out.push(cross(prev, cur));
                    out.push(cur);
                }
                (false, false) => {}
            }
        }
    }
    out
}

/// Clips a line to a box. A line that leaves and comes back becomes several parts.
pub fn clip_line(line: &[P], b: &BBox) -> Vec<Vec<P>> {
    let mut parts = Vec::new();
    let mut current: Vec<P> = Vec::new();
    for w in line.windows(2) {
        match clip_segment(w[0], w[1], b) {
            Some((s, e, s_cut, e_cut)) => {
                if current.is_empty() || s_cut {
                    if current.len() >= 2 {
                        parts.push(std::mem::take(&mut current));
                    }
                    current.clear();
                    current.push(s);
                }
                current.push(e);
                if e_cut {
                    parts.push(std::mem::take(&mut current));
                }
            }
            None => {
                if current.len() >= 2 {
                    parts.push(std::mem::take(&mut current));
                }
                current.clear();
            }
        }
    }
    if current.len() >= 2 {
        parts.push(current);
    }
    parts
}

/// Liang-Barsky. Returns the clipped segment and whether each end was cut.
fn clip_segment(a: P, c: P, b: &BBox) -> Option<(P, P, bool, bool)> {
    let (dx, dy) = (c[0] - a[0], c[1] - a[1]);
    let (mut t0, mut t1) = (0.0_f64, 1.0_f64);
    for (p, q) in [
        (-dx, a[0] - b.min_x),
        (dx, b.max_x - a[0]),
        (-dy, a[1] - b.min_y),
        (dy, b.max_y - a[1]),
    ] {
        if p == 0.0 {
            if q < 0.0 {
                return None;
            }
        } else {
            let r = q / p;
            if p < 0.0 {
                t0 = t0.max(r);
            } else {
                t1 = t1.min(r);
            }
            if t0 > t1 {
                return None;
            }
        }
    }
    let s = [a[0] + t0 * dx, a[1] + t0 * dy];
    let e = [a[0] + t1 * dx, a[1] + t1 * dy];
    Some((s, e, t0 > 0.0, t1 < 1.0))
}
