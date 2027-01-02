import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/checks.ts",
    "./server-plugins/alerts.ts",
  ],
  routeRules: { "/**": { headers: SECURITY_HEADERS } },
  handlers: [
    {
      route: "/badge/:slug",
      method: "GET",
      handler: "./src/features/public/server/badge-route.ts",
    },
  ],
});
