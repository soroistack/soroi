import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { files } from "./paths";

// Vector tiles in the OpenMapTiles layer names, one PMTiles file, made by our Rust builder
// in builder/. Needs a Rust toolchain (cargo). The first run compiles the builder.
// Two files: the region in full detail, cut to its outline, and the world at low detail.
function builder(...args: string[]) {
  const result = spawnSync(
    "cargo",
    [
      "run",
      "--release",
      "--quiet",
      "--manifest-path",
      resolve("builder/Cargo.toml"),
      "--",
      ...args,
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}

builder(
  "tiles",
  files.osm,
  files.tiles,
  ...(existsSync(files.poly) ? [files.poly] : []),
);
builder("world", files.world, files.worldTiles);
