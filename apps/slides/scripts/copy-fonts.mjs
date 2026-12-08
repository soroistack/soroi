// Copies Excalidraw's fonts to public/fonts, so the canvas does not load them from a CDN.
// Xiaolai (CJK, 13 MB) stays on the CDN.
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const app = join(import.meta.dirname, "..");
const from = join(app, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const to = join(app, "public/fonts");
if (existsSync(to)) rmSync(to, { recursive: true });
cpSync(from, to, {
  recursive: true,
  filter: (path) => !path.includes("Xiaolai"),
});
console.info("Copied Excalidraw fonts to public/fonts.");
