import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  publicDir: false,
  resolve: {
    dedupe: ["react", "react-dom", "lucide-react", "sonner"],
  },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    viteReact(),
    tailwindcss(),
  ],
  build: {
    outDir: "../../packages/laravel-apis/resources/page",
    emptyOutDir: true,
    assetsInlineLimit: 100_000,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/site-page/main.tsx",
      output: {
        entryFileNames: "apis.js",
        assetFileNames: "apis[extname]",
        inlineDynamicImports: true,
      },
    },
  },
});
