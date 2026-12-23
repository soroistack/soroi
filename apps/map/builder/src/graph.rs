use crate::osm::{OsmData, Tags, Way, tag};
use anyhow::Result;
use std::collections::{HashMap, HashSet};
use std::io::Write;

// The road graph for routing in the web app (src/features/routing/server/graph.ts reads it).
// Nodes are junctions; an edge is the road between two junctions, with its shape, its speed
// per travel mode and direction, and its posted speed limit. The file is a header and flat
// little-endian arrays, so the app loads it into typed arrays without parsing.

pub const MAGIC: &[u8; 4] = b"SMG1";

pub const FLAG_ROUNDABOUT: u8 = 1;
pub const FLAG_FERRY: u8 = 2;
/// The edge sits on a car network piece of a few roads that does not reach the rest.
pub const FLAG_SMALL_CAR: u8 = 4;
/// The same for all travel modes together.
pub const FLAG_SMALL_ANY: u8 = 8;
pub const FLAG_LINK: u8 = 16;

/// Node flag: bollards and blocks that stop cars.
pub const NODE_CAR_BARRIER: u8 = 1;

const SMALL_PIECE_NODES: usize = 200;

pub fn relation_wanted(tags: &Tags) -> bool {
    tag(tags, "type") == Some("restriction")
}

pub fn way_wanted(tags: &Tags) -> bool {
    tag(tags, "highway").is_some() || tag(tags, "route") == Some("ferry")
}

pub fn node_wanted(tags: &Tags) -> bool {
    tag(tags, "barrier").is_some()
}

/// Road classes. The app reads them by number.
#[derive(Clone, Copy, PartialEq)]
enum Class {
    Motorway = 0,
    Trunk,
    Primary,
    Secondary,
    Tertiary,
    Unclassified,
    Residential,
    LivingStreet,
    Service,
    Track,
    Path,
    Cycleway,
    Footway,
    Steps,
    Ferry,
}

fn class_of(tags: &Tags) -> Option<Class> {
    if tag(tags, "route") == Some("ferry") {
        return Some(Class::Ferry);
    }
    if tag(tags, "area") == Some("yes") {
        return None;
    }
    Some(match tag(tags, "highway")? {
        "motorway" | "motorway_link" => Class::Motorway,
        "trunk" | "trunk_link" => Class::Trunk,
        "primary" | "primary_link" => Class::Primary,
        "secondary" | "secondary_link" => Class::Secondary,
        "tertiary" | "tertiary_link" => Class::Tertiary,
        "unclassified" | "road" => Class::Unclassified,
        "residential" => Class::Residential,
        "living_street" => Class::LivingStreet,
        "service" => Class::Service,
        "track" => Class::Track,
        "path" | "bridleway" => Class::Path,
        "cycleway" => Class::Cycleway,
        "footway" | "pedestrian" | "corridor" => Class::Footway,
        "steps" => Class::Steps,
        _ => return None,
    })
}

/// Posted limit in km/h. Estonian implicit limits come as "EE:urban" and the like.
pub fn parse_maxspeed(value: &str) -> Option<u8> {
    match value {
        "EE:urban" => return Some(50),
        "EE:rural" => return Some(90),
        "EE:motorway" => return Some(110),
        "EE:living_street" => return Some(20),
        "walk" => return Some(6),
        _ => {}
    }
    let digits: String = value.chars().take_while(|c| c.is_ascii_digit()).collect();
    let number: f64 = digits.parse().ok()?;
    let kmh = if value.contains("mph") {
        number * 1.609
    } else {
        number
    };
    (kmh > 0.0 && kmh < 255.0).then_some(kmh.round() as u8)
}

fn posted_limit(tags: &Tags) -> Option<u8> {
    ["maxspeed", "maxspeed:type", "source:maxspeed", "zone:maxspeed"]
        .iter()
        .find_map(|key| tag(tags, key).and_then(parse_maxspeed))
}

/// The most specific access tag wins, like "motorcar" over "access".
fn allowed(tags: &Tags, keys: &[&str]) -> Option<bool> {
    let value = keys.iter().find_map(|key| tag(tags, key))?;
    Some(!matches!(
        value,
        "no" | "private"
            | "agricultural"
            | "forestry"
            | "emergency"
            | "psv"
            | "bus"
            | "delivery"
            | "military"
    ))
}

fn oneway(tags: &Tags, class: Class) -> i8 {
    match tag(tags, "oneway") {
        Some("yes" | "1" | "true") => return 1,
        Some("-1" | "reverse") => return -1,
        Some("no" | "0" | "false") => return 0,
        _ => {}
    }
    let roundabout = matches!(tag(tags, "junction"), Some("roundabout" | "circular"));
    if roundabout || (class == Class::Motorway && tag(tags, "highway") != Some("motorway_link")) {
        return 1;
    }
    if tag(tags, "highway") == Some("motorway_link") {
        return 1;
    }
    0
}

/// Ferry speed from its `duration` tag ("1:30", "0:25:00" or minutes), else 15 km/h.
fn ferry_speed(tags: &Tags, metres: f64) -> u8 {
    let seconds = tag(tags, "duration").and_then(|d| {
        let parts: Vec<f64> = d
            .split(':')
            .map(|p| p.trim().parse().ok())
            .collect::<Option<_>>()?;
        Some(match parts.as_slice() {
            [m] => m * 60.0,
            [h, m] => h * 3600.0 + m * 60.0,
            [h, m, s] => h * 3600.0 + m * 60.0 + s,
            _ => return None,
        })
    });
    match seconds {
        Some(s) if s > 0.0 => ((metres / s) * 3.6).clamp(3.0, 60.0) as u8,
        _ => 15,
    }
}

struct Speeds {
    car: [u8; 2],
    bike: [u8; 2],
    foot: u8,
}

fn car_speed(class: Class, tags: &Tags) -> u8 {
    // Typical speed without a posted limit, and the most a posted limit may give.
    let (default, most) = match class {
        Class::Motorway => (100, 120),
        Class::Trunk => (80, 100),
        Class::Primary => (70, 90),
        Class::Secondary => (60, 90),
        Class::Tertiary => (50, 80),
        Class::Unclassified => (45, 70),
        Class::Residential => (30, 45),
        Class::LivingStreet => (10, 15),
        Class::Service => (15, 25),
        Class::Track => (15, 25),
        _ => return 0,
    };
    let parking = matches!(
        tag(tags, "service"),
        Some("parking_aisle" | "driveway" | "drive-through")
    );
    if parking {
        return 10;
    }
    match posted_limit(tags) {
        Some(limit) => ((f64::from(limit) * 0.9) as u8).min(most).max(5),
        None => default,
    }
}

fn speeds(class: Class, tags: &Tags, metres: f64) -> Speeds {
    if class == Class::Ferry {
        let speed = ferry_speed(tags, metres);
        let car = allowed(tags, &["motorcar", "motor_vehicle"]).unwrap_or(false);
        let bike = allowed(tags, &["bicycle"]).unwrap_or(true);
        let foot = allowed(tags, &["foot"]).unwrap_or(true);
        let pick = |ok: bool| if ok { speed } else { 0 };
        return Speeds {
            car: [pick(car); 2],
            bike: [pick(bike); 2],
            foot: pick(foot),
        };
    }
    let way = oneway(tags, class);
    let directions = |speed: u8, honour_oneway: bool| -> [u8; 2] {
        if !honour_oneway {
            return [speed, speed];
        }
        match way {
            1 => [speed, 0],
            -1 => [0, speed],
            _ => [speed, speed],
        }
    };

    let car_ok = allowed(tags, &["motorcar", "motor_vehicle", "vehicle", "access"]).unwrap_or(true);
    let car = if car_ok { car_speed(class, tags) } else { 0 };

    let bike_value = tag(tags, "bicycle");
    let bike_ok = allowed(tags, &["bicycle", "vehicle", "access"]).unwrap_or(true);
    let designated = matches!(bike_value, Some("yes" | "designated" | "permissive"));
    let mut bike = match class {
        Class::Motorway => 0,
        Class::Trunk => 12,
        Class::Primary => 15,
        Class::Secondary => 16,
        Class::Tertiary | Class::Unclassified | Class::Residential => 18,
        Class::LivingStreet | Class::Service | Class::Track => 13,
        Class::Path => 14,
        Class::Cycleway => 18,
        Class::Footway if designated => 14,
        // Pushing the bike.
        Class::Footway => 5,
        Class::Steps => 2,
        Class::Ferry => 0,
    };
    if !bike_ok || bike_value == Some("dismount") && bike > 0 {
        bike = if bike_value == Some("dismount") { 5 } else { 0 };
    }
    let bike_contraflow = tag(tags, "oneway:bicycle") == Some("no")
        || tags
            .iter()
            .any(|(k, v)| k.starts_with("cycleway") && v.starts_with("opposite"));

    let foot_ok = allowed(tags, &["foot", "access"]).unwrap_or(true);
    let sidewalk = matches!(tag(tags, "sidewalk"), Some("both" | "left" | "right" | "yes"));
    let foot = match class {
        Class::Motorway => 0,
        Class::Trunk if !sidewalk && tag(tags, "foot") != Some("yes") => 0,
        Class::Steps => 3,
        _ => 5,
    };
    Speeds {
        car: directions(car, true),
        bike: directions(bike, !bike_contraflow),
        foot: if foot_ok { foot } else { 0 },
    }
}

fn haversine(a: [f64; 2], b: [f64; 2]) -> f64 {
    let (la1, la2) = (a[1].to_radians(), b[1].to_radians());
    let dlat = la2 - la1;
    let dlon = (b[0] - a[0]).to_radians();
    let h = (dlat / 2.0).sin().powi(2) + la1.cos() * la2.cos() * (dlon / 2.0).sin().powi(2);
    2.0 * 6_371_008.8 * h.sqrt().asin()
}

#[derive(Default)]
pub struct Graph {
    pub node_lon: Vec<i32>,
    pub node_lat: Vec<i32>,
    pub node_flags: Vec<u8>,
    pub edge_from: Vec<u32>,
    pub edge_to: Vec<u32>,
    pub edge_length: Vec<f32>,
    pub edge_geom_start: Vec<u32>,
    pub edge_name: Vec<u32>,
    pub car_fwd: Vec<u8>,
    pub car_bwd: Vec<u8>,
    pub bike_fwd: Vec<u8>,
    pub bike_bwd: Vec<u8>,
    pub foot: Vec<u8>,
    pub maxspeed: Vec<u8>,
    pub class: Vec<u8>,
    pub flags: Vec<u8>,
    pub geom_lon: Vec<i32>,
    pub geom_lat: Vec<i32>,
    /// Turn restrictions as (from edge, via node, to edge, 1 for "only_").
    pub restrictions: Vec<(u32, u32, u32, u8)>,
    pub names: Vec<String>,
}

fn e7(v: f64) -> i32 {
    (v * 1e7).round() as i32
}

struct UnionFind(Vec<u32>);

impl UnionFind {
    fn find(&mut self, mut x: u32) -> u32 {
        while self.0[x as usize] != x {
            let parent = self.0[self.0[x as usize] as usize];
            self.0[x as usize] = parent;
            x = parent;
        }
        x
    }

    fn union(&mut self, a: u32, b: u32) {
        let (ra, rb) = (self.find(a), self.find(b));
        if ra != rb {
            self.0[ra as usize] = rb;
        }
    }
}

/// Marks edges on network pieces with fewer than SMALL_PIECE_NODES junctions.
fn mark_small(graph: &mut Graph, flag: u8, include: impl Fn(&Graph, usize) -> bool) {
    let n = graph.node_lon.len();
    let mut sets = UnionFind((0..n as u32).collect());
    for e in 0..graph.edge_from.len() {
        if include(graph, e) {
            sets.union(graph.edge_from[e], graph.edge_to[e]);
        }
    }
    let mut size = vec![0usize; n];
    for v in 0..n as u32 {
        size[sets.find(v) as usize] += 1;
    }
    for e in 0..graph.edge_from.len() {
        if size[sets.find(graph.edge_from[e]) as usize] < SMALL_PIECE_NODES {
            graph.flags[e] |= flag;
        }
    }
}

pub fn build(data: &OsmData) -> Graph {
    let mut ways: Vec<(&Way, Class)> = data
        .ways
        .values()
        .filter_map(|w| class_of(&w.tags).map(|c| (w, c)))
        .filter(|(w, _)| w.refs.len() >= 2 && data.nodes.line(&w.refs).is_some())
        .collect();
    ways.sort_unstable_by_key(|(w, _)| w.id);

    let barriers: HashMap<i64, &Tags> = data
        .tagged_nodes
        .iter()
        .filter(|n| {
            matches!(
                tag(&n.tags, "barrier"),
                Some("bollard" | "block" | "jersey_barrier" | "cycle_barrier" | "kissing_gate" | "stile")
            ) && allowed(&n.tags, &["motorcar", "motor_vehicle", "access"]) != Some(true)
        })
        .map(|n| (n.id, &n.tags))
        .collect();

    let mut uses: HashMap<i64, u32> = HashMap::new();
    for (way, _) in &ways {
        for r in &way.refs {
            *uses.entry(*r).or_default() += 1;
        }
    }
    let is_junction = |id: i64| uses.get(&id).copied().unwrap_or(0) >= 2 || barriers.contains_key(&id);

    let mut graph = Graph {
        names: vec![String::new()],
        ..Default::default()
    };
    let mut node_index: HashMap<i64, u32> = HashMap::new();
    let mut name_index: HashMap<String, u32> = HashMap::new();
    let mut way_edges: HashMap<i64, Vec<u32>> = HashMap::new();
    let mut node_of = |graph: &mut Graph, id: i64, p: [f64; 2]| -> u32 {
        *node_index.entry(id).or_insert_with(|| {
            graph.node_lon.push(e7(p[0]));
            graph.node_lat.push(e7(p[1]));
            graph.node_flags.push(if barriers.contains_key(&id) {
                NODE_CAR_BARRIER
            } else {
                0
            });
            (graph.node_lon.len() - 1) as u32
        })
    };

    for (way, class) in &ways {
        let points = data.nodes.line(&way.refs).expect("checked above");
        let link = tag(&way.tags, "highway").is_some_and(|h| h.ends_with("_link"));
        // A road number stands in for a missing name on main roads, not on slip roads.
        let numbered = matches!(
            class,
            Class::Motorway | Class::Trunk | Class::Primary | Class::Secondary
        );
        let reference = if numbered && !link {
            tag(&way.tags, "ref")
        } else {
            None
        };
        let name = tag(&way.tags, "name").or(reference).unwrap_or("");
        let name_id = if name.is_empty() {
            0
        } else {
            *name_index.entry(name.to_owned()).or_insert_with(|| {
                graph.names.push(name.to_owned());
                (graph.names.len() - 1) as u32
            })
        };
        let roundabout = matches!(tag(&way.tags, "junction"), Some("roundabout" | "circular"));
        let limit = posted_limit(&way.tags).unwrap_or(0);

        let mut start = 0;
        for i in 1..way.refs.len() {
            let last = i == way.refs.len() - 1;
            if !last && !is_junction(way.refs[i]) {
                continue;
            }
            let length: f64 = (start..i).map(|k| haversine(points[k], points[k + 1])).sum();
            let s = speeds(*class, &way.tags, length);
            if s.car == [0, 0] && s.bike == [0, 0] && s.foot == 0 {
                start = i;
                continue;
            }
            let from = node_of(&mut graph, way.refs[start], points[start]);
            let to = node_of(&mut graph, way.refs[i], points[i]);
            let edge = graph.edge_from.len() as u32;
            graph.edge_from.push(from);
            graph.edge_to.push(to);
            graph.edge_length.push(length.max(0.1) as f32);
            graph.edge_geom_start.push(graph.geom_lon.len() as u32);
            for p in &points[start + 1..i] {
                graph.geom_lon.push(e7(p[0]));
                graph.geom_lat.push(e7(p[1]));
            }
            graph.edge_name.push(name_id);
            graph.car_fwd.push(s.car[0]);
            graph.car_bwd.push(s.car[1]);
            graph.bike_fwd.push(s.bike[0]);
            graph.bike_bwd.push(s.bike[1]);
            graph.foot.push(s.foot);
            graph.maxspeed.push(limit);
            graph.class.push(*class as u8);
            let mut flags = 0;
            if roundabout {
                flags |= FLAG_ROUNDABOUT;
            }
            if *class == Class::Ferry {
                flags |= FLAG_FERRY;
            }
            if link {
                flags |= FLAG_LINK;
            }
            graph.flags.push(flags);
            way_edges.entry(way.id).or_default().push(edge);
            start = i;
        }
    }
    graph.edge_geom_start.push(graph.geom_lon.len() as u32);

    mark_small(&mut graph, FLAG_SMALL_CAR, |g, e| {
        g.car_fwd[e] > 0 || g.car_bwd[e] > 0
    });
    mark_small(&mut graph, FLAG_SMALL_ANY, |_, _| true);

    let edge_at = |graph: &Graph, way: i64, node: u32| -> Option<u32> {
        way_edges
            .get(&way)?
            .iter()
            .copied()
            .find(|&e| graph.edge_from[e as usize] == node || graph.edge_to[e as usize] == node)
    };
    let mut seen = HashSet::new();
    for relation in &data.relations {
        let tags = &relation.tags;
        let value = tag(tags, "restriction")
            .or_else(|| tag(tags, "restriction:motorcar"))
            .or_else(|| tag(tags, "restriction:motor_vehicle"));
        let Some(value) = value else { continue };
        if tag(tags, "except").is_some_and(|e| e.contains("motorcar")) {
            continue;
        }
        let kind = if value.starts_with("only_") {
            1
        } else if value.starts_with("no_") {
            0
        } else {
            continue;
        };
        let way_with = |role: &str| relation.ways.iter().find(|(_, r)| r == role).map(|(id, _)| *id);
        let (Some(from_way), Some(to_way)) = (way_with("from"), way_with("to")) else {
            continue;
        };
        let Some(via) = relation.nodes.iter().find(|(_, r)| r == "via").map(|(id, _)| *id) else {
            continue;
        };
        let Some(&via_node) = node_index.get(&via) else {
            continue;
        };
        let (Some(from), Some(to)) = (
            edge_at(&graph, from_way, via_node),
            edge_at(&graph, to_way, via_node),
        ) else {
            continue;
        };
        if seen.insert((from, via_node, to)) {
            graph.restrictions.push((from, via_node, to, kind));
        }
    }
    graph
}

fn put<T: Copy>(out: &mut Vec<u8>, values: &[T], bytes: impl Fn(T) -> Vec<u8>) {
    for v in values {
        out.extend(bytes(*v));
    }
    while !out.len().is_multiple_of(4) {
        out.push(0);
    }
}

pub fn write(graph: &Graph, out: &mut impl Write) -> Result<()> {
    let mut buf: Vec<u8> = Vec::new();
    buf.extend_from_slice(MAGIC);
    let name_bytes: Vec<u8> = graph.names.iter().flat_map(|n| n.bytes()).collect();
    let header = [
        graph.node_lon.len() as u32,
        graph.edge_from.len() as u32,
        graph.geom_lon.len() as u32,
        graph.restrictions.len() as u32,
        graph.names.len() as u32,
        name_bytes.len() as u32,
    ];
    put(&mut buf, &header, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.node_lon, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.node_lat, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.node_flags, |v| vec![v]);
    put(&mut buf, &graph.edge_from, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.edge_to, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.edge_length, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.edge_geom_start, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.edge_name, |v| v.to_le_bytes().to_vec());
    for column in [
        &graph.car_fwd,
        &graph.car_bwd,
        &graph.bike_fwd,
        &graph.bike_bwd,
        &graph.foot,
        &graph.maxspeed,
        &graph.class,
        &graph.flags,
    ] {
        put(&mut buf, column, |v| vec![v]);
    }
    put(&mut buf, &graph.geom_lon, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &graph.geom_lat, |v| v.to_le_bytes().to_vec());
    let r = &graph.restrictions;
    put(&mut buf, &r.iter().map(|x| x.0).collect::<Vec<_>>(), |v| {
        v.to_le_bytes().to_vec()
    });
    put(&mut buf, &r.iter().map(|x| x.1).collect::<Vec<_>>(), |v| {
        v.to_le_bytes().to_vec()
    });
    put(&mut buf, &r.iter().map(|x| x.2).collect::<Vec<_>>(), |v| {
        v.to_le_bytes().to_vec()
    });
    put(&mut buf, &r.iter().map(|x| x.3).collect::<Vec<_>>(), |v| vec![v]);
    let mut offset = 0u32;
    let mut offsets = vec![0u32];
    for name in &graph.names {
        offset += name.len() as u32;
        offsets.push(offset);
    }
    put(&mut buf, &offsets, |v| v.to_le_bytes().to_vec());
    put(&mut buf, &name_bytes, |v| vec![v]);
    out.write_all(&buf)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tags(pairs: &[(&str, &str)]) -> Tags {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn reads_estonian_limits() {
        assert_eq!(parse_maxspeed("EE:urban"), Some(50));
        assert_eq!(parse_maxspeed("70"), Some(70));
        assert_eq!(parse_maxspeed("none"), None);
    }

    #[test]
    fn oneway_streets_have_one_car_direction() {
        let t = tags(&[("highway", "residential"), ("oneway", "yes")]);
        let s = speeds(Class::Residential, &t, 100.0);
        assert_eq!(s.car, [30, 0]);
        assert_eq!(s.foot, 5);
    }

    #[test]
    fn bikes_may_ride_against_a_marked_oneway() {
        let t = tags(&[
            ("highway", "residential"),
            ("oneway", "yes"),
            ("oneway:bicycle", "no"),
        ]);
        let s = speeds(Class::Residential, &t, 100.0);
        assert_eq!(s.bike, [18, 18]);
    }

    #[test]
    fn private_roads_have_no_cars() {
        let t = tags(&[("highway", "service"), ("access", "private")]);
        assert_eq!(speeds(Class::Service, &t, 100.0).car, [0, 0]);
    }

    #[test]
    fn ferry_speed_comes_from_duration() {
        let t = tags(&[("route", "ferry"), ("duration", "0:30")]);
        assert_eq!(ferry_speed(&t, 10_000.0), 20);
    }
}
