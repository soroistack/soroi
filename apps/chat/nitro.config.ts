import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/bridge-worker.ts",
    "./server-plugins/webhook-worker.ts",
    "./server-plugins/call-worker.ts",
  ],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
    "/emoji/**": {
      headers: { "cache-control": "public, max-age=31536000, immutable" },
    },
  },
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
    {
      route: "/api/bridges/files/:id/:index",
      method: "GET",
      handler: "./src/features/bridges/server/outside-file-route.ts",
    },
    {
      route: "/api/bridges/avatars/:bot/:user",
      method: "GET",
      handler: "./src/features/bridges/server/person-photo-route.ts",
    },
    {
      route: "/api/shared-files/:link/:file/:key",
      method: "GET",
      handler: "./src/features/bridges/server/shared-file-route.ts",
    },
    {
      route: "/api/avatars/:color/:initials",
      method: "GET",
      handler: "./src/features/bridges/server/avatar-route.ts",
    },
  ],
});
