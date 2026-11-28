import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  server: { port: 3460, strictPort: true },
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] }), tanstackStart(), viteReact()],
});
