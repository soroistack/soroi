// Copies the pdf.js data files the viewer loads on demand: CMaps for CJK fonts, the 14 standard
// fonts, the wasm image decoders and ICC colour profiles. They go to public/pdfjs, which git ignores.
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(app, "node_modules/pdfjs-dist");
const to = join(app, "public/pdfjs");
mkdirSync(to, { recursive: true });
for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"])
  cpSync(join(from, folder), join(to, folder), { recursive: true });
