import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { defineHandler } from "nitro/h3";
import { env } from "~/platform/env";

// Glyph ranges for map labels, like /fonts/Noto Sans Regular/0-255.pbf.
// MapLibre asks for a comma-separated font stack; the first font we have wins.
const RANGE = /^\d+-\d+\.pbf$/;
const FONT = /^[A-Za-z ]+$/;

export default defineHandler(async (event) => {
  const { stack = "", range = "" } = event.context.params ?? {};
  if (!RANGE.test(range)) return new Response("Not found", { status: 404 });
  for (const font of decodeURIComponent(stack).split(",")) {
    const name = font.trim();
    if (!FONT.test(name)) continue;
    try {
      const data = await readFile(
        resolve(env.MAP_DATA_DIR, "fonts", name, range),
      );
      return new Response(data, {
        headers: {
          "content-type": "application/x-protobuf",
          "cache-control": "public, max-age=604800, immutable",
          "access-control-allow-origin": "*",
        },
      });
    } catch {
      // Try the next font in the stack.
    }
  }
  return new Response("Not found", { status: 404 });
});
