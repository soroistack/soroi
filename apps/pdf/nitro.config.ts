import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  // Copies pdf.js as packages instead of bundling it. Bundling it costs 500 MB more build memory.
  traceDeps: ["unpdf", "pdfjs-dist*"],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
  ],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
  },
  handlers: [
    {
      route: "/api/content/:id",
      method: "GET",
      handler: "./src/features/uploads/server/content-route.ts",
    },
  ],
});
