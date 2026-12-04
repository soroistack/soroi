use std::collections::{HashMap, HashSet};

use anyhow::Result;
use osmpbf::{Element, ElementReader, RelMemberType};

pub type Tags = Vec<(String, String)>;

pub struct Way {
    pub id: i64,
    pub tags: Tags,
    pub refs: Vec<i64>,
}

pub struct Relation {
    pub tags: Tags,
    /// Member ways with their roles.
    pub ways: Vec<(i64, String)>,
    /// Member nodes with their roles, such as the "via" node of a turn restriction.
    pub nodes: Vec<(i64, String)>,
}

pub struct TaggedNode {
    pub id: i64,
    pub lon: f64,
    pub lat: f64,
    pub tags: Tags,
}

/// Node positions, sorted by id, for looking up the nodes of a way.
pub struct NodeStore {
    ids: Vec<i64>,
    coords: Vec<(i32, i32)>,
}

impl NodeStore {
    /// Longitude and latitude of a node.
    pub fn get(&self, id: i64) -> Option<[f64; 2]> {
        let index = self.ids.binary_search(&id).ok()?;
        let (lon, lat) = self.coords[index];
        Some([f64::from(lon) * 1e-7, f64::from(lat) * 1e-7])
    }

    /// The area that holds 99.8% of the nodes, as [min_lon, min_lat, max_lon, max_lat]. Drops
    /// the few far nodes of long ferry lines and borders that reach out of the extract.
    pub fn core_bounds(&self) -> [f64; 4] {
        let pick = |values: &mut Vec<i32>| {
            let n = values.len();
            let lo = *values.select_nth_unstable(n / 1000).1;
            let hi = *values.select_nth_unstable(n - 1 - n / 1000).1;
            (f64::from(lo) * 1e-7, f64::from(hi) * 1e-7)
        };
        let (min_lon, max_lon) = pick(&mut self.coords.iter().map(|c| c.0).collect());
        let (min_lat, max_lat) = pick(&mut self.coords.iter().map(|c| c.1).collect());
        [min_lon, min_lat, max_lon, max_lat]
    }

    /// The positions of a way's nodes. None when a node is missing from the extract.
    pub fn line(&self, refs: &[i64]) -> Option<Vec<[f64; 2]>> {
        refs.iter().map(|id| self.get(*id)).collect()
    }
}

pub struct OsmData {
    pub nodes: NodeStore,
    pub tagged_nodes: Vec<TaggedNode>,
    pub ways: HashMap<i64, Way>,
    pub relations: Vec<Relation>,
}

pub fn tag<'a>(tags: &'a Tags, key: &str) -> Option<&'a str> {
    tags.iter().find(|(k, _)| k == key).map(|(_, v)| v.as_str())
}

fn collect_tags<'a>(iter: impl Iterator<Item = (&'a str, &'a str)>) -> Tags {
    iter.map(|(k, v)| (k.to_owned(), v.to_owned())).collect()
}

/// Multipolygons and country borders, for the tiles.
pub fn map_relation(tags: &Tags) -> bool {
    match tag(tags, "type") {
        Some("multipolygon") => true,
        Some("boundary") => tag(tags, "admin_level") == Some("2"),
        _ => false,
    }
}

#[derive(Default)]
struct Chunk {
    nodes: Vec<(i64, i32, i32)>,
    tagged: Vec<TaggedNode>,
    ways: Vec<Way>,
}

fn merge(mut a: Chunk, mut b: Chunk) -> Chunk {
    if a.nodes.len() < b.nodes.len() {
        std::mem::swap(&mut a, &mut b);
    }
    a.nodes.append(&mut b.nodes);
    a.tagged.append(&mut b.tagged);
    a.ways.append(&mut b.ways);
    a
}

/// Reads the extract in two passes. The first finds the relations, so the second knows which
/// untagged ways it must keep as relation members.
pub fn read(
    path: &str,
    relation_wanted: impl Fn(&Tags) -> bool + Sync,
    way_wanted: impl Fn(&Tags) -> bool + Sync,
    node_wanted: impl Fn(&Tags) -> bool + Sync,
) -> Result<OsmData> {
    let relations: Vec<Relation> = ElementReader::from_path(path)?.par_map_reduce(
        |element| match element {
            Element::Relation(relation) => {
                let tags = collect_tags(relation.tags());
                if !relation_wanted(&tags) {
                    return Vec::new();
                }
                let members = |kind: RelMemberType| -> Vec<(i64, String)> {
                    relation
                        .members()
                        .filter(|m| m.member_type == kind)
                        .map(|m| (m.member_id, m.role().unwrap_or("").to_owned()))
                        .collect()
                };
                vec![Relation {
                    tags,
                    ways: members(RelMemberType::Way),
                    nodes: members(RelMemberType::Node),
                }]
            }
            _ => Vec::new(),
        },
        Vec::new,
        |mut a, mut b| {
            a.append(&mut b);
            a
        },
    )?;
    let members: HashSet<i64> = relations
        .iter()
        .flat_map(|r| r.ways.iter().map(|(id, _)| *id))
        .collect();

    let chunk = ElementReader::from_path(path)?.par_map_reduce(
        |element| {
            let mut chunk = Chunk::default();
            match element {
                Element::DenseNode(node) => {
                    chunk
                        .nodes
                        .push((node.id(), node.decimicro_lon(), node.decimicro_lat()));
                    let tags = collect_tags(node.tags());
                    if !tags.is_empty() && node_wanted(&tags) {
                        chunk.tagged.push(TaggedNode {
                            id: node.id(),
                            lon: node.lon(),
                            lat: node.lat(),
                            tags,
                        });
                    }
                }
                Element::Node(node) => {
                    chunk
                        .nodes
                        .push((node.id(), node.decimicro_lon(), node.decimicro_lat()));
                    let tags = collect_tags(node.tags());
                    if !tags.is_empty() && node_wanted(&tags) {
                        chunk.tagged.push(TaggedNode {
                            id: node.id(),
                            lon: node.lon(),
                            lat: node.lat(),
                            tags,
                        });
                    }
                }
                Element::Way(way) => {
                    let tags = collect_tags(way.tags());
                    if members.contains(&way.id()) || way_wanted(&tags) {
                        chunk.ways.push(Way {
                            id: way.id(),
                            tags,
                            refs: way.refs().collect(),
                        });
                    }
                }
                Element::Relation(_) => {}
            }
            chunk
        },
        Chunk::default,
        merge,
    )?;

    let mut nodes = chunk.nodes;
    nodes.sort_unstable_by_key(|n| n.0);
    let store = NodeStore {
        ids: nodes.iter().map(|n| n.0).collect(),
        coords: nodes.iter().map(|n| (n.1, n.2)).collect(),
    };
    Ok(OsmData {
        nodes: store,
        tagged_nodes: chunk.tagged,
        ways: chunk.ways.into_iter().map(|w| (w.id, w)).collect(),
        relations,
    })
}
