import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom", "@tanstack/react-router", "lucide-react"],
  },
  server: {
    port: Number(process.env.PORT ?? 3005),
    // gitd picks the port and proxies to it, so Vite must not move to another one.
    strictPort: true,
    host: process.env.HOST ?? "127.0.0.1",
    fs: { allow: ["../..", "../../../../packages"] },
  },
  build: {
    rollupOptions: {
      maxParallelFileOps: 2,
      // Bun's built-in module (the Postgres client). The server always runs on Bun.
      external: ["bun"],
    },
  },
  plugins: [
    tsConfigPaths({
      projects: ["./tsconfig.json"],
    }),
    nitro(),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
  ],
});
