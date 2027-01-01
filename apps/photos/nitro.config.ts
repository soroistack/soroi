import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/trash-purge.ts",
  ],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
    "/media/**": {
      headers: {
        ...SECURITY_HEADERS,
        "content-security-policy":
          "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      },
    },
  },
  handlers: [
    {
      route: "/media/:id/:variant",
      method: "GET",
      handler: "./src/features/media/server/media-route.ts",
    },
  ],
});
