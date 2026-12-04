import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { DATA_DIR, files } from "./paths";

// `import` builds the routing graph into data/graph-cache. `serve` runs the routing server on
// localhost:8989 (and imports first when the graph is missing).
const command = process.argv[2] === "serve" ? "server" : "import";
const result = spawnSync(
  "java",
  [
    `-Xmx${process.env.MAP_JAVA_MEMORY ?? "2g"}`,
    `-Ddw.graphhopper.datareader.file=${files.osm}`,
    "-jar",
    files.graphhopper,
    command,
    resolve("routing/config.yml"),
  ],
  { stdio: "inherit", cwd: DATA_DIR },
);
process.exit(result.status ?? 1);
