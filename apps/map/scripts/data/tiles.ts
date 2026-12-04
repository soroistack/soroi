import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { files } from "./paths";

// Vector tiles in the OpenMapTiles layer names, one PMTiles file, made by our Rust builder
// in builder/. Needs a Rust toolchain (cargo). The first run compiles the builder.
const result = spawnSync(
  "cargo",
  [
    "run",
    "--release",
    "--quiet",
    "--manifest-path",
    resolve("builder/Cargo.toml"),
    "--",
    "tiles",
    files.osm,
    files.tiles,
  ],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
