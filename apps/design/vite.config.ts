import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

import { lucideIcons } from "./scripts/lucide-icons-plugin";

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
  server: { port: 3095 },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    nitro(),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
    lucideIcons(),
  ],
});
