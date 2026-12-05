mod graph;
mod osm;

use anyhow::{Context, Result, bail};
use std::fs::File;
use std::io::BufWriter;
use std::time::Instant;

const USAGE: &str = "usage: map-builder graph <in.osm.pbf> <out.graph>";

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
        Some("graph") if args.len() == 4 => routing_graph(&args[2], &args[3]),
        _ => bail!(USAGE),
    }
}
