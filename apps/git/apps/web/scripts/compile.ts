// Turns the Nitro bun-preset output into one executable, and a zstd copy that the plaingit Rust binary embeds.
// Run after `vite build`. crates/gitd/build.rs reads dist/plaingit-web.zst.
import { $ } from "bun";

const out = "dist/plaingit-web";
await $`rm -rf dist && mkdir -p dist`;
await $`bun build .output/server/index.mjs --compile --minify --sourcemap=none --outfile ${out}`;
const raw = await Bun.file(out).bytes();
const packed = Bun.zstdCompressSync(raw, { level: 12 });
await Bun.write(`${out}.zst`, packed);
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
console.log(`${out}: ${mb(raw.length)}, zstd ${mb(packed.length)}`);
