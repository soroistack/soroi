// Moves "key|English text" literals from the code into src/locales/en.json and leaves the key.
// Usage: node scripts/i18n/harvest.mjs src
import fs from "node:fs";
import path from "node:path";
const root = process.argv[2];
const enPath = path.join(root, "locales/en.json");
const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
const set = (k, v) => {
  const p = k.split(".");
  let o = en;
  for (const x of p.slice(0, -1)) {
    if (typeof o[x] !== "object") o[x] = {};
    o = o[x];
  }
  if (typeof o[p.at(-1)] === "string" && o[p.at(-1)] !== v)
    console.warn(`changed ${k}`);
  o[p.at(-1)] = v;
};
let n = 0;
function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|ts)$/.test(f)) {
      const s = fs.readFileSync(p, "utf8");
      const r = s.replace(
        /"([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)\|((?:[^"\\]|\\.)*)"/g,
        (_, k, v) => {
          set(k, JSON.parse(`"${v}"`));
          n++;
          return `"${k}"`;
        },
      );
      if (r !== s) fs.writeFileSync(p, r);
    }
  }
}
walk(root);
const sortDeep = (o) =>
  typeof o === "string"
    ? o
    : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sortDeep(v)]));
fs.writeFileSync(enPath, JSON.stringify(sortDeep(en), null, 2) + "\n");
console.log(`harvested ${n}`);
