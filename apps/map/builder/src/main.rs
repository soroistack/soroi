mod coast;
mod features;
mod geom;
mod graph;
mod mvt;
mod osm;
mod rings;
mod tiler;

use anyhow::{Context, Result, bail};
use pmtiles::{Compression, PmTilesWriter, TileCoord, TileId, TileType};
use std::fs::File;
use std::io::BufWriter;
use std::time::Instant;

const USAGE: &str =
    "usage: map-builder tiles <in.osm.pbf> <out.pmtiles>\n       map-builder graph <in.osm.pbf> <out.graph>";

const METADATA: &str = r#"{"name":"Soroi Map","attribution":"© OpenStreetMap contributors","vector_layers":[
{"id":"earth","fields":{"class":"String"}},
{"id":"water","fields":{"class":"String","name":"String"}},
{"id":"landcover","fields":{"class":"String"}},
{"id":"landuse","fields":{"class":"String"}},
{"id":"park","fields":{"class":"String","name":"String"}},
{"id":"waterway","fields":{"class":"String","name":"String"}},
{"id":"boundary","fields":{"admin_level":"Number","maritime":"Number"}},
{"id":"building","fields":{"class":"String"}},
{"id":"transportation","fields":{"class":"String","brunnel":"String","oneway":"Number"}},
{"id":"transportation_name","fields":{"class":"String","name":"String"}},
{"id":"water_name","fields":{"class":"String","name":"String"}},
{"id":"place","fields":{"class":"String","name":"String"}},
{"id":"housenumber","fields":{"housenumber":"String"}},
{"id":"poi","fields":{"class":"String","rank":"Number","name":"String"}}]}"#;

fn tiles(input: &str, output: &str) -> Result<()> {
    let start = Instant::now();
    let data = osm::read(
        input,
        osm::map_relation,
        features::way_wanted,
        features::node_wanted,
    )
    .with_context(|| format!("reading {input}"))?;
    eprintln!(
        "read {} tagged nodes, {} ways, {} relations in {:.0?}",
        data.tagged_nodes.len(),
        data.ways.len(),
        data.relations.len(),
        start.elapsed()
    );
    let [west, south, east, north] = data.nodes.core_bounds();
    let mut features = features::build(&data);
    drop(data);
    eprintln!("built {} features in {:.0?}", features.len(), start.elapsed());

    let mut tiles = tiler::build(&mut features);
    tiles.sort_unstable_by_key(|t| u64::from(TileId::from(TileCoord::new(t.z, t.x, t.y).unwrap())));
    eprintln!("cut {} tiles in {:.0?}", tiles.len(), start.elapsed());

    // Written next to the target and renamed, so a running server never reads a half-written file.
    let partial = format!("{output}.partial");
    let file = BufWriter::new(File::create(&partial).with_context(|| format!("creating {partial}"))?);
    let mut writer = PmTilesWriter::new(TileType::Mvt)
        .precompressed(Compression::Gzip)
        .min_zoom(0)
        .max_zoom(features::MAX_ZOOM)
        .bounds(west, south, east, north)
        .center((west + east) / 2.0, (south + north) / 2.0)
        .center_zoom(10)
        .metadata(METADATA)
        .create(file)?;
    let bytes: usize = tiles.iter().map(|t| t.data.len()).sum();
    for t in &tiles {
        writer.add_tile(TileCoord::new(t.z, t.x, t.y)?, &t.data)?;
    }
    writer.finalize()?;
    std::fs::rename(&partial, output)?;
    eprintln!(
        "wrote {output}, {} MB, in {:.0?}",
        bytes / 1_000_000,
        start.elapsed()
    );
    Ok(())
}

fn routing_graph(input: &str, output: &str) -> Result<()> {
    let start = Instant::now();
    let data = osm::read(
        input,
        graph::relation_wanted,
        graph::way_wanted,
        graph::node_wanted,
    )
    .with_context(|| format!("reading {input}"))?;
    let graph = graph::build(&data);
    drop(data);
    eprintln!(
        "built {} junctions, {} roads, {} turn restrictions in {:.0?}",
        graph.node_lon.len(),
        graph.edge_from.len(),
        graph.restrictions.len(),
        start.elapsed()
    );
    let partial = format!("{output}.partial");
    let mut file = BufWriter::new(File::create(&partial).with_context(|| format!("creating {partial}"))?);
    graph::write(&graph, &mut file)?;
    drop(file);
    std::fs::rename(&partial, output)?;
    let size = std::fs::metadata(output)?.len();
    eprintln!(
        "wrote {output}, {} MB, in {:.0?}",
        size / 1_000_000,
        start.elapsed()
    );
    Ok(())
}

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().collect();
    match args.get(1).map(String::as_str) {
        Some("tiles") if args.len() == 4 => tiles(&args[2], &args[3]),
        Some("graph") if args.len() == 4 => routing_graph(&args[2], &args[3]),
        _ => bail!(USAGE),
    }
}
