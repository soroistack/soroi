import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
  ],
  routeRules: { "/**": { headers: SECURITY_HEADERS } },
  handlers: [
    {
      route: "/api/social/picture/:id",
      method: "GET",
      handler: "./src/features/social-api/server/picture-route.ts",
    },
  ],
});
