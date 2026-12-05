use crate::features::{Feature, Value, point_feature, polygon, push, s};
use crate::geom::{Geom, P, project};
use anyhow::{Context, Result};
use serde_json::Value as Json;

// The whole world at low detail, from Natural Earth GeoJSON files (public domain), in the
// same OpenMapTiles layers and classes as the region tiles, so one style draws both.

pub const MAX_ZOOM: u8 = 8;

type Props = serde_json::Map<String, Json>;

fn read(dir: &str, name: &str) -> Result<Vec<(Props, Json)>> {
    let path = format!("{dir}/{name}.geojson");
    let text = std::fs::read_to_string(&path).with_context(|| format!("reading {path}"))?;
    let json: Json = serde_json::from_str(&text).with_context(|| format!("parsing {path}"))?;
    let features = json["features"].as_array().cloned().unwrap_or_default();
    Ok(features
        .into_iter()
        .filter_map(|mut f| {
            let geometry = f.get_mut("geometry")?.take();
            let props = f.get_mut("properties")?.as_object()?.clone();
            (!geometry.is_null()).then_some((props, geometry))
        })
        .collect())
}

fn text<'a>(props: &'a Props, key: &str) -> &'a str {
    props.get(key).and_then(Json::as_str).unwrap_or("")
}

fn number(props: &Props, key: &str) -> f64 {
    props.get(key).and_then(Json::as_f64).unwrap_or(0.0)
}

/// Natural Earth's own zoom for a feature, as our first zoom. Missing means always.
fn zoom(props: &Props, key: &str) -> u8 {
    (number(props, key).floor().clamp(0.0, f64::from(MAX_ZOOM))) as u8
}

fn point(c: &Json) -> Option<P> {
    Some(project([c.get(0)?.as_f64()?, c.get(1)?.as_f64()?]))
}

fn line(c: &Json) -> Vec<P> {
    c.as_array()
        .map(|a| a.iter().filter_map(point).collect())
        .unwrap_or_default()
}

fn lines(g: &Json) -> Vec<Vec<P>> {
    let c = &g["coordinates"];
    let parts = match g["type"].as_str() {
        Some("LineString") => vec![line(c)],
        Some("MultiLineString") => c
            .as_array()
            .map(|a| a.iter().map(line).collect())
            .unwrap_or_default(),
        _ => Vec::new(),
    };
    parts.into_iter().filter(|l| l.len() >= 2).collect()
}

/// Each polygon as one ring list: the outer ring first, then its holes.
fn polygons(g: &Json) -> Vec<Vec<Vec<P>>> {
    let rings = |p: &Json| -> Vec<Vec<P>> {
        p.as_array()
            .map(|a| a.iter().map(line).filter(|r| r.len() >= 3).collect())
            .unwrap_or_default()
    };
    let c = &g["coordinates"];
    let parts = match g["type"].as_str() {
        Some("Polygon") => vec![rings(c)],
        Some("MultiPolygon") => c
            .as_array()
            .map(|a| a.iter().map(rings).collect())
            .unwrap_or_default(),
        _ => Vec::new(),
    };
    parts.into_iter().filter(|p| !p.is_empty()).collect()
}

fn add_polygons(
    out: &mut Vec<Feature>,
    layer: &'static str,
    min_zoom: u8,
    props: Vec<(&'static str, Value)>,
    g: &Json,
) {
    for mut rings in polygons(g) {
        let holes = rings.split_off(1);
        push(
            out,
            layer,
            min_zoom,
            props.clone(),
            Geom::Polygon(polygon(rings, holes)),
        );
    }
}

fn add_lines(
    out: &mut Vec<Feature>,
    layer: &'static str,
    min_zoom: u8,
    props: Vec<(&'static str, Value)>,
    g: &Json,
) {
    let parts = lines(g);
    if !parts.is_empty() {
        push(out, layer, min_zoom, props, Geom::Lines(parts));
    }
}

/// Natural Earth road types in OpenMapTiles classes. Ferries and tracks are left out.
fn road_class(props: &Props) -> Option<&'static str> {
    if number(props, "expressway") == 1.0 {
        return Some("motorway");
    }
    match text(props, "type") {
        "Major Highway" | "Beltway" | "Bypass" => Some("trunk"),
        "Secondary Highway" => Some("primary"),
        "Road" | "Unknown" => Some("secondary"),
        _ => None,
    }
}

pub fn build(dir: &str) -> Result<Vec<Feature>> {
    let mut out = Vec::new();
    for (_, g) in read(dir, "ne_10m_land")? {
        add_polygons(&mut out, "earth", 0, vec![("class", s("land"))], &g);
    }
    for (p, g) in read(dir, "ne_10m_urban_areas")? {
        add_polygons(
            &mut out,
            "landuse",
            zoom(&p, "min_zoom").max(4),
            vec![("class", s("residential"))],
            &g,
        );
    }
    for (p, g) in read(dir, "ne_10m_lakes")? {
        let props = vec![("class", s("lake")), ("name", s(text(&p, "name")))];
        add_polygons(&mut out, "water", zoom(&p, "min_zoom"), props, &g);
    }
    for (p, g) in read(dir, "ne_10m_rivers_lake_centerlines")? {
        let props = vec![("class", s("river")), ("name", s(text(&p, "name")))];
        add_lines(&mut out, "waterway", zoom(&p, "min_zoom").max(3), props, &g);
    }
    for (p, g) in read(dir, "ne_10m_admin_0_boundary_lines_land")? {
        let props = vec![("admin_level", Value::Int(2)), ("maritime", Value::Int(0))];
        add_lines(&mut out, "boundary", zoom(&p, "MIN_ZOOM"), props, &g);
    }
    for (p, g) in read(dir, "ne_10m_admin_1_states_provinces_lines")? {
        let props = vec![("admin_level", Value::Int(4)), ("maritime", Value::Int(0))];
        add_lines(&mut out, "boundary", zoom(&p, "MIN_ZOOM").max(4), props, &g);
    }
    for (p, g) in read(dir, "ne_10m_roads")? {
        let Some(class) = road_class(&p) else { continue };
        add_lines(
            &mut out,
            "transportation",
            zoom(&p, "min_zoom").max(4),
            vec![("class", s(class))],
            &g,
        );
    }
    for (p, g) in read(dir, "ne_10m_populated_places_simple")? {
        let Some(at) = point(&g["coordinates"]) else {
            continue;
        };
        let capital = number(&p, "adm0cap") == 1.0;
        let big = capital || number(&p, "pop_max") >= 1_000_000.0;
        let props = vec![
            ("class", s(if big { "city" } else { "town" })),
            ("name", s(text(&p, "name"))),
        ];
        point_feature(&mut out, "place", zoom(&p, "min_zoom").max(2), props, at);
    }
    for (p, _) in read(dir, "ne_10m_admin_0_countries")? {
        let at = project([number(&p, "LABEL_X"), number(&p, "LABEL_Y")]);
        let props = vec![("class", s("country")), ("name", s(text(&p, "NAME")))];
        point_feature(&mut out, "place", zoom(&p, "MIN_LABEL"), props, at);
    }
    Ok(out)
}
