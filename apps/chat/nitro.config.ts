import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/webhook-worker.ts",
  ],
  routeRules: { "/**": { headers: SECURITY_HEADERS } },
  handlers: [
    {
      route: "/api/files/:id",
      method: "GET",
      handler: "./src/features/files/server/file-route.ts",
    },
    {
      route: "/api/emojis/:id",
      method: "GET",
      handler: "./src/features/emojis/server/emoji-route.ts",
    },
  ],
});
