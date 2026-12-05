use crate::coast;
use crate::geom::{BBox, Geom, P, bbox_of, centroid, point_in_ring, project, ring_area};
use crate::osm::{OsmData, Tags, tag};
use crate::outline;
use crate::rings::assemble;
use geo::MultiPolygon;
use std::collections::HashSet;

// Turns OSM objects into features in the OpenMapTiles layer names and classes that the
// web map style reads. Only what the style draws is kept.

#[derive(Clone)]
pub enum Value {
    Str(String),
    Int(i64),
}

pub struct Feature {
    pub layer: &'static str,
    pub min_zoom: u8,
    pub props: Vec<(&'static str, Value)>,
    pub geom: Geom,
    pub bbox: BBox,
}

pub const MAX_ZOOM: u8 = 14;

pub(crate) fn s(v: &str) -> Value {
    Value::Str(v.to_owned())
}

fn names(tags: &Tags, props: &mut Vec<(&'static str, Value)>) {
    if let Some(name) = tag(tags, "name") {
        props.push(("name", s(name)));
    }
    if let Some(name) = tag(tags, "name:et") {
        props.push(("name:et", s(name)));
    }
}

/// Lowest zoom where a polygon of this area (in world units squared) is at least `px` pixels wide.
fn zoom_for_area(area: f64, px: f64, floor: u8) -> u8 {
    let side = area.abs().sqrt() * 512.0;
    if side <= 0.0 {
        return MAX_ZOOM;
    }
    let z = (px / side).log2().ceil();
    (z.max(f64::from(floor)) as u8).min(MAX_ZOOM)
}

pub fn way_wanted(tags: &Tags) -> bool {
    tags.iter().any(|(k, _)| {
        matches!(
            k.as_str(),
            "highway"
                | "railway"
                | "waterway"
                | "building"
                | "landuse"
                | "natural"
                | "leisure"
                | "boundary"
                | "amenity"
                | "shop"
                | "tourism"
                | "addr:housenumber"
        )
    })
}

pub fn node_wanted(tags: &Tags) -> bool {
    tags.iter().any(|(k, v)| {
        matches!(
            k.as_str(),
            "place" | "amenity" | "shop" | "tourism" | "office" | "addr:housenumber"
        ) || (k == "railway" && v == "station")
    })
}

struct Road {
    class: &'static str,
    min_zoom: u8,
}

fn road(tags: &Tags) -> Option<Road> {
    if tag(tags, "area") == Some("yes") {
        return None;
    }
    let highway = tag(tags, "highway");
    let (class, min_zoom) = match highway {
        Some("motorway" | "motorway_link") => ("motorway", 4),
        Some("trunk" | "trunk_link") => ("trunk", 5),
        Some("primary" | "primary_link") => ("primary", 7),
        Some("secondary" | "secondary_link") => ("secondary", 9),
        Some("tertiary" | "tertiary_link") => ("tertiary", 10),
        Some("residential" | "unclassified" | "living_street" | "road") => ("minor", 12),
        Some("service") => ("service", 13),
        Some("track") => ("track", 14),
        Some("path" | "footway" | "cycleway" | "bridleway" | "steps" | "pedestrian") => ("path", 14),
        _ => match tag(tags, "railway") {
            Some("rail") if tag(tags, "service").is_some() => ("rail", 13),
            Some("rail") => ("rail", 9),
            _ => return None,
        },
    };
    let link = highway.is_some_and(|h| h.ends_with("_link"));
    Some(Road {
        class,
        min_zoom: if link { min_zoom.max(11) } else { min_zoom },
    })
}

fn waterway(tags: &Tags) -> Option<(&'static str, u8)> {
    Some(match tag(tags, "waterway")? {
        "river" => ("river", 8),
        "canal" => ("canal", 10),
        "stream" => ("stream", 12),
        "ditch" => ("ditch", 13),
        "drain" => ("drain", 13),
        _ => return None,
    })
}

/// Layer, class and lowest zoom floor for an area. Buildings start at 14.
fn area_class(tags: &Tags) -> Option<(&'static str, &'static str, u8)> {
    if tag(tags, "building").is_some_and(|v| v != "no") {
        return Some(("building", "building", 14));
    }
    match tag(tags, "natural") {
        Some("water") => return Some(("water", "lake", 4)),
        Some("wood") => return Some(("landcover", "wood", 7)),
        Some("wetland") => return Some(("landcover", "wetland", 8)),
        Some("grassland" | "heath" | "scrub") => return Some(("landcover", "grass", 9)),
        _ => {}
    }
    if tag(tags, "waterway") == Some("riverbank") {
        return Some(("water", "river", 6));
    }
    match tag(tags, "landuse") {
        Some("reservoir" | "basin") => return Some(("water", "lake", 6)),
        Some("forest") => return Some(("landcover", "wood", 7)),
        Some("farmland" | "orchard" | "vineyard" | "allotments" | "farmyard") => {
            return Some(("landcover", "farmland", 8));
        }
        Some("meadow" | "grass" | "village_green" | "recreation_ground") => {
            return Some(("landcover", "grass", 9));
        }
        Some("residential") => return Some(("landuse", "residential", 8)),
        Some("industrial") => return Some(("landuse", "industrial", 9)),
        Some("commercial") => return Some(("landuse", "commercial", 9)),
        Some("retail") => return Some(("landuse", "retail", 9)),
        _ => {}
    }
    match tag(tags, "leisure") {
        Some("park" | "garden") => return Some(("park", "park", 9)),
        Some("nature_reserve") => return Some(("park", "nature_reserve", 6)),
        _ => {}
    }
    if tag(tags, "boundary") == Some("national_park") {
        return Some(("park", "national_park", 5));
    }
    None
}

fn place(tags: &Tags) -> Option<(&'static str, u8)> {
    tag(tags, "name")?;
    Some(match tag(tags, "place")? {
        "city" => ("city", 3),
        "town" => ("town", 6),
        "village" => ("village", 9),
        "suburb" => ("suburb", 11),
        "quarter" => ("quarter", 12),
        "hamlet" => ("hamlet", 12),
        "neighbourhood" => ("neighbourhood", 13),
        "isolated_dwelling" => ("isolated_dwelling", 13),
        _ => return None,
    })
}

/// Class and rank of a point of interest. A lower rank shows at a lower zoom.
fn poi(tags: &Tags) -> Option<(String, i64)> {
    tag(tags, "name")?;
    if tag(tags, "railway") == Some("station") {
        return Some(("railway".into(), 5));
    }
    if let Some(v) = tag(tags, "amenity") {
        let rank = match v {
            "hospital" | "university" | "college" | "townhall" => 5,
            "school" | "library" | "theatre" | "cinema" | "place_of_worship" | "police" | "fire_station"
            | "marketplace" => 15,
            "bench" | "waste_basket" | "parking_space" | "bicycle_parking" | "vending_machine" => {
                return None;
            }
            _ => 30,
        };
        return Some((v.to_owned(), rank));
    }
    if let Some(v) = tag(tags, "tourism") {
        let rank = match v {
            "museum" | "attraction" | "zoo" => 5,
            "hotel" => 15,
            "information" => return None,
            _ => 30,
        };
        return Some((v.to_owned(), rank));
    }
    if let Some(v) = tag(tags, "shop") {
        let rank = match v {
            "mall" => 5,
            "supermarket" | "department_store" => 15,
            _ => 50,
        };
        return Some((v.to_owned(), rank));
    }
    if tag(tags, "leisure") == Some("stadium") {
        return Some(("stadium".into(), 5));
    }
    if tag(tags, "office").is_some() {
        return Some(("office".into(), 50));
    }
    None
}

pub(crate) fn point_feature(
    out: &mut Vec<Feature>,
    layer: &'static str,
    min_zoom: u8,
    props: Vec<(&'static str, Value)>,
    p: P,
) {
    let geom = Geom::Point(p);
    let bbox = bbox_of(&geom);
    out.push(Feature {
        layer,
        min_zoom,
        props,
        geom,
        bbox,
    });
}

pub(crate) fn push(
    out: &mut Vec<Feature>,
    layer: &'static str,
    min_zoom: u8,
    props: Vec<(&'static str, Value)>,
    geom: Geom,
) {
    let bbox = bbox_of(&geom);
    out.push(Feature {
        layer,
        min_zoom,
        props,
        geom,
        bbox,
    });
}

/// Labels, house numbers and POIs that sit on an area: placed at its centre.
fn area_points(out: &mut Vec<Feature>, tags: &Tags, outer: &[P], layer: &str, class: &str, area_zoom: u8) {
    let c = centroid(outer);
    let c = if point_in_ring(c, outer) { c } else { outer[0] };
    if let Some(number) = tag(tags, "addr:housenumber") {
        point_feature(out, "housenumber", 14, vec![("housenumber", s(number))], c);
    }
    if let Some((class, rank)) = poi(tags) {
        let mut props = vec![("class", Value::Str(class)), ("rank", Value::Int(rank))];
        names(tags, &mut props);
        point_feature(out, "poi", 14, props, c);
    }
    if layer == "water" && tag(tags, "name").is_some() {
        let mut props = vec![("class", s(class))];
        names(tags, &mut props);
        point_feature(out, "water_name", area_zoom.max(8), props, c);
    }
}

/// Orders rings as the tiler wants: each outer ring (positive area) with its holes after it.
pub(crate) fn polygon(outers: Vec<Vec<P>>, inners: Vec<Vec<P>>) -> Vec<Vec<P>> {
    let mut groups: Vec<(Vec<P>, Vec<Vec<P>>)> = outers
        .into_iter()
        .map(|mut r| {
            if ring_area(&r) < 0.0 {
                r.reverse();
            }
            (r, Vec::new())
        })
        .collect();
    for mut inner in inners {
        if ring_area(&inner) > 0.0 {
            inner.reverse();
        }
        let probe = inner[0];
        let owner = groups
            .iter()
            .enumerate()
            .filter(|(_, (outer, _))| point_in_ring(probe, outer))
            .min_by(|a, b| ring_area(&a.1.0).total_cmp(&ring_area(&b.1.0)))
            .map(|(i, _)| i);
        if let Some(i) = owner {
            groups[i].1.push(inner);
        }
    }
    groups
        .into_iter()
        .flat_map(|(o, holes)| std::iter::once(o).chain(holes))
        .collect()
}

fn add_area(out: &mut Vec<Feature>, tags: &Tags, rings: Vec<Vec<P>>) {
    let Some((layer, class, floor)) = area_class(tags) else {
        if let Some(first) = rings.first() {
            area_points(out, tags, first, "", "", MAX_ZOOM);
        }
        return;
    };
    let area: f64 = rings.iter().map(|r| ring_area(r)).sum();
    let min_zoom = if layer == "building" {
        14
    } else {
        zoom_for_area(area, 6.0, floor)
    };
    area_points(out, tags, &rings[0], layer, class, min_zoom);
    let mut props = vec![("class", s(class))];
    if layer == "water" || layer == "park" {
        names(tags, &mut props);
    }
    push(out, layer, min_zoom, props, Geom::Polygon(rings));
}

fn add_line(out: &mut Vec<Feature>, tags: &Tags, line: Vec<P>) {
    if let Some(road) = road(tags) {
        let mut props = vec![("class", s(road.class))];
        if tag(tags, "bridge").is_some_and(|v| v != "no") {
            props.push(("brunnel", s("bridge")));
        } else if tag(tags, "tunnel").is_some_and(|v| v != "no") {
            props.push(("brunnel", s("tunnel")));
        }
        if tag(tags, "oneway") == Some("yes") {
            props.push(("oneway", Value::Int(1)));
        }
        if road.class != "path" && road.class != "rail" && tag(tags, "name").is_some() {
            let mut name_props = vec![("class", s(road.class))];
            names(tags, &mut name_props);
            push(
                out,
                "transportation_name",
                road.min_zoom.max(13),
                name_props,
                Geom::Lines(vec![line.clone()]),
            );
        }
        push(
            out,
            "transportation",
            road.min_zoom,
            props,
            Geom::Lines(vec![line]),
        );
    } else if let Some((class, min_zoom)) = waterway(tags) {
        let mut props = vec![("class", s(class))];
        names(tags, &mut props);
        push(out, "waterway", min_zoom, props, Geom::Lines(vec![line]));
    }
}

fn is_area(tags: &Tags, refs: &[i64]) -> bool {
    refs.len() >= 4
        && refs[0] == *refs.last().unwrap()
        && tag(tags, "area") != Some("no")
        && (area_class(tags).is_some() || poi(tags).is_some() || tag(tags, "addr:housenumber").is_some())
        && tag(tags, "highway").is_none_or(|_| tag(tags, "area") == Some("yes"))
}

pub fn build(data: &OsmData, outline: Option<&MultiPolygon<f64>>) -> Vec<Feature> {
    let mut out = Vec::new();
    let projected =
        |refs: &[i64]| -> Option<Vec<P>> { Some(data.nodes.line(refs)?.into_iter().map(project).collect()) };

    for node in &data.tagged_nodes {
        let p = project([node.lon, node.lat]);
        let tags = &node.tags;
        if let Some((class, min_zoom)) = place(tags) {
            let mut props = vec![("class", s(class))];
            names(tags, &mut props);
            point_feature(&mut out, "place", min_zoom, props, p);
            continue;
        }
        if let Some((class, rank)) = poi(tags) {
            let mut props = vec![("class", Value::Str(class)), ("rank", Value::Int(rank))];
            names(tags, &mut props);
            point_feature(&mut out, "poi", 14, props, p);
        }
        if let Some(number) = tag(tags, "addr:housenumber") {
            point_feature(&mut out, "housenumber", 14, vec![("housenumber", s(number))], p);
        }
    }

    let mut coast_ways: Vec<Vec<i64>> = Vec::new();
    for way in data.ways.values() {
        let tags = &way.tags;
        if tag(tags, "natural") == Some("coastline") {
            coast_ways.push(way.refs.clone());
            continue;
        }
        if tags.is_empty() {
            continue;
        }
        let Some(line) = projected(&way.refs) else {
            continue;
        };
        if is_area(tags, &way.refs) {
            let mut ring = line;
            ring.pop();
            add_area(&mut out, tags, polygon(vec![ring], vec![]));
        } else {
            add_line(&mut out, tags, line);
        }
    }

    let mut border_ways: HashSet<i64> = HashSet::new();
    for relation in &data.relations {
        let tags = &relation.tags;
        if tag(tags, "type") == Some("boundary") {
            border_ways.extend(relation.ways.iter().map(|(id, _)| *id));
            continue;
        }
        if area_class(tags).is_none() && poi(tags).is_none() {
            continue;
        }
        let member_refs = |inner: bool| -> Vec<Vec<i64>> {
            relation
                .ways
                .iter()
                .filter(|(_, role)| (role == "inner") == inner)
                .filter_map(|(id, _)| data.ways.get(id).map(|w| w.refs.clone()))
                .collect()
        };
        let to_rings = |chains: Vec<Vec<i64>>| -> Vec<Vec<P>> {
            chains
                .into_iter()
                .filter_map(|refs| {
                    let mut ring = projected(&refs)?;
                    ring.pop();
                    Some(ring)
                })
                .collect()
        };
        let outers = to_rings(assemble(&member_refs(false), true).0);
        let inners = to_rings(assemble(&member_refs(true), true).0);
        if outers.is_empty() {
            continue;
        }
        add_area(&mut out, tags, polygon(outers, inners));
    }

    for id in border_ways {
        let Some(way) = data.ways.get(&id) else { continue };
        let Some(line) = projected(&way.refs) else {
            continue;
        };
        // A border on the shore is already drawn by the land edge.
        let maritime = i64::from(
            tag(&way.tags, "maritime") == Some("yes") || tag(&way.tags, "natural") == Some("coastline"),
        );
        let props = vec![("admin_level", Value::Int(2)), ("maritime", Value::Int(maritime))];
        push(&mut out, "boundary", 0, props, Geom::Lines(vec![line]));
    }

    add_coast(&mut out, data, &coast_ways, outline);
    if let Some(outline) = outline {
        for rings in outline::rings(outline) {
            let rings: Vec<Vec<P>> = rings
                .into_iter()
                .map(|r| r.into_iter().map(project).collect())
                .collect();
            let (outer, holes) = rings.split_first().expect("a ring");
            push(
                &mut out,
                "coverage",
                0,
                vec![],
                Geom::Polygon(polygon(vec![outer.clone()], holes.to_vec())),
            );
        }
    }
    out
}

fn add_coast(
    out: &mut Vec<Feature>,
    data: &OsmData,
    coast_ways: &[Vec<i64>],
    outline: Option<&MultiPolygon<f64>>,
) {
    let (closed, open) = assemble(coast_ways, false);
    let lonlat = |chains: Vec<Vec<i64>>| -> Vec<Vec<[f64; 2]>> {
        chains
            .into_iter()
            .filter_map(|refs| data.nodes.line(&refs))
            .collect()
    };
    let (closed, open) = (lonlat(closed), lonlat(open));
    let [min_x, min_y, max_x, max_y] = data.nodes.core_bounds();
    let pad = 0.1;
    let bounds = BBox {
        min_x: min_x - pad,
        min_y: min_y - pad,
        max_x: max_x + pad,
        max_y: max_y + pad,
    };
    let result = coast::build(closed, open, bounds);
    // Land and sea close along the box around the extract. Cut to the outline, so the world
    // tiles show outside it.
    let shapes = |rings: Vec<Vec<[f64; 2]>>| -> Vec<Vec<Vec<P>>> {
        let parts = match outline {
            Some(outline) => outline::clip(rings, outline),
            None => rings.into_iter().map(|r| vec![r]).collect(),
        };
        parts
            .into_iter()
            .map(|part| {
                part.into_iter()
                    .map(|r| r.into_iter().map(project).collect())
                    .collect()
            })
            .collect()
    };
    for rings in shapes(result.land) {
        let area = ring_area(&rings[0]);
        let min_zoom = zoom_for_area(area, 2.0, 0);
        let (outer, holes) = rings.split_first().expect("a ring");
        push(
            out,
            "earth",
            min_zoom,
            vec![("class", s("land"))],
            Geom::Polygon(polygon(vec![outer.clone()], holes.to_vec())),
        );
    }
    for rings in shapes(result.sea) {
        let area = ring_area(&rings[0]);
        let min_zoom = zoom_for_area(area, 4.0, 4);
        let (outer, holes) = rings.split_first().expect("a ring");
        push(
            out,
            "water",
            min_zoom,
            vec![("class", s("ocean"))],
            Geom::Polygon(polygon(vec![outer.clone()], holes.to_vec())),
        );
    }
}
