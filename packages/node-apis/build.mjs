import { readFile, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });

await build({
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outdir: "dist",
  packages: "external",
  logLevel: "warning",
  entryPoints: ["src/express.ts", "src/fastify.ts", "src/hono.ts", "src/nest.ts", "src/next.ts", "src/cli.ts"],
  define: {
    PAGE_JS: JSON.stringify(await readFile("page/apis.js", "utf8")),
    PAGE_CSS: JSON.stringify(await readFile("page/apis.css", "utf8")),
  },
});
