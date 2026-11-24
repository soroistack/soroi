import { defineConfig } from "nitro";

export default defineConfig({
  // The bun preset runs on Bun.serve, and `bun build --compile` turns its output into one file.
  preset: "bun",
  // Static files go into the server bundle, so the compiled binary needs no folder next to it.
  serveStatic: "inline",
  plugins: [
    "./server-plugins/exit-on-shutdown.ts",
    "./server-plugins/cli.ts",
    "./server-plugins/background-jobs.ts",
  ],
  scanDirs: ["."],
});
