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
      route: "/files/:id",
      method: "GET",
      handler: "./src/features/files/server/file-route.ts",
    },
    {
      route: "/files/:id/:name",
      method: "GET",
      handler: "./src/features/files/server/file-route.ts",
    },
  ],
});
