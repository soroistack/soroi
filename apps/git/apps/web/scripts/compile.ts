// Turns the Nitro bun-preset output into one executable, and a zstd copy that the plaingit Rust binary embeds.
// Run after `vite build`. crates/gitd/build.rs reads dist/plaingit-web.zst.
import { $ } from "bun";

const out = "dist/plaingit-web";
// PLAINGIT_WEB_TARGET picks the Bun runtime to embed, like bun-linux-arm64. The default is this machine's.
const target = process.env.PLAINGIT_WEB_TARGET
  ? [`--target=${process.env.PLAINGIT_WEB_TARGET}`]
  : [];
await $`rm -rf dist && mkdir -p dist`;
await $`bun build .output/server/index.mjs --compile ${target} --minify --sourcemap=none --outfile ${out}`;
const raw = await Bun.file(out).bytes();
const packed = Bun.zstdCompressSync(raw, { level: 12 });
await Bun.write(`${out}.zst`, packed);
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
console.log(`${out}: ${mb(raw.length)}, zstd ${mb(packed.length)}`);
