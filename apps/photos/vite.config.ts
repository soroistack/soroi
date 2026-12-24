import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "@tanstack/react-router",
      "lucide-react",
      "sonner",
    ],
  },
  server: {
    port: 3140,
    strictPort: true,
    fs: { allow: [".", "../../packages"] },
  },
  // MapLibre starts its own web worker from its file URL, which breaks in Vite's pre-bundled copy.
  optimizeDeps: { exclude: ["maplibre-gl"] },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    nitro(),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
  ],
});
