import { execFileSync } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";

import { DATA_DIR, files, REGION } from "./paths";

// Pinned versions. A new version needs a rebuild of the tiles or the graph.
const GRAPHHOPPER =
  "https://github.com/graphhopper/graphhopper/releases/download/11.1/graphhopper-web-11.1.jar";
// Glyphs for map labels (Noto Sans, OFL), made by Protomaps from the same fonts.
const FONTS =
  "https://codeload.github.com/protomaps/basemaps-assets/zip/refs/heads/main";

async function download(url: string, target: string, { force = false } = {}) {
  if (existsSync(target) && !force) {
    console.info(`Have ${target}`);
    return;
  }
  mkdirSync(dirname(target), { recursive: true });
  console.info(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok || !response.body)
    throw new Error(`${url}: ${response.status}`);
  const part = `${target}.part`;
  await pipeline(
    Readable.fromWeb(response.body as ReadableStream<Uint8Array>),
    createWriteStream(part),
  );
  renameSync(part, target);
}

const fresh = process.argv.includes("--fresh");
await download(
  `https://download.geofabrik.de/${REGION}-latest.osm.pbf`,
  files.osm,
  { force: fresh },
);
await download(GRAPHHOPPER, files.graphhopper);

if (!existsSync(resolve(files.fonts, "Noto Sans Regular"))) {
  const zip = resolve(DATA_DIR, "basemaps-assets.zip");
  await download(FONTS, zip);
  const unpacked = resolve(DATA_DIR, "basemaps-assets-main");
  rmSync(unpacked, { recursive: true, force: true });
  execFileSync("unzip", [
    "-q",
    zip,
    "basemaps-assets-main/fonts/*",
    "-d",
    DATA_DIR,
  ]);
  rmSync(files.fonts, { recursive: true, force: true });
  renameSync(resolve(unpacked, "fonts"), files.fonts);
  rmSync(unpacked, { recursive: true, force: true });
  rmSync(zip);
}
console.info("Downloaded.");
