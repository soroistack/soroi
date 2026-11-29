import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // @soroi/admin-ui is linked with its own node_modules. One React copy keeps hooks working.
  resolve: { dedupe: ["react", "react-dom"] },
  server: { port: 5320, strictPort: true },
});
