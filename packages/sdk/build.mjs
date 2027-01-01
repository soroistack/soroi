// Two builds of the same sources: one for Node, Bun and Deno, one for browsers.
// Each build splits shared code into chunks, so SoroiError is one class per build.
import { rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });

const common = { bundle: true, format: "esm", target: "es2022", splitting: true, logLevel: "warning" };

await build({
  ...common,
  platform: "node",
  outdir: "dist/server",
  entryPoints: {
    server: "src/server.ts",
    errors: "src/errors/node.ts",
    email: "src/email/index.ts",
    issues: "src/issues/index.ts",
    feedback: "src/feedback/index.ts",
  },
});

await build({
  ...common,
  platform: "browser",
  outdir: "dist/browser",
  entryPoints: {
    client: "src/client.ts",
    errors: "src/errors/browser.ts",
    analytics: "src/analytics/index.ts",
    feedback: "src/feedback/index.ts",
    "server-browser": "src/server-browser.ts",
    "server-only": "src/server-only.ts",
  },
});

// The script-tag build that Soroi Monitor serves as /monitor.js. It is not in the npm package.
await build({
  bundle: true,
  format: "iife",
  target: "es2020",
  minify: true,
  platform: "browser",
  entryPoints: ["src/errors/script.ts"],
  outfile: "script/monitor.js",
  logLevel: "warning",
});
