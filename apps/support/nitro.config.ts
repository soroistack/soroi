import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: ["./server-plugins/security-headers.ts"],
  routeRules: { "/**": { headers: SECURITY_HEADERS } },
  handlers: [
    {
      route: "/api/channels/media/:message/:index",
      method: "GET",
      handler: "./src/features/channels/server/media-route.ts",
    },
  ],
});
