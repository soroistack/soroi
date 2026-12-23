import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { files } from "./paths";

// The road graph for routing, made by our Rust builder in builder/. The app loads it on the
// first route request and again within 10 s after a rebuild. MAP_BUILDER names a built
// builder binary (the Dockerfile has one); without it cargo builds and runs it.
const builder = process.env.MAP_BUILDER;
const [command, ...prefix] = builder
  ? [builder]
  : [
      "cargo",
      "run",
      "--release",
      "--quiet",
      "--manifest-path",
      resolve("builder/Cargo.toml"),
      "--",
    ];
const result = spawnSync(
  command!,
  [...prefix, "graph", files.osm, files.graph],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
