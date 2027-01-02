import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/purge-trash.ts",
    "./server-plugins/slow-uploads.ts",
  ],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
    // The file page shows PDFs in a frame of this app.
    "/api/content/**": {
      headers: {
        ...SECURITY_HEADERS,
        "x-frame-options": "SAMEORIGIN",
        "content-security-policy":
          "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
      },
    },
    "/dav/**": {
      headers: {
        ...SECURITY_HEADERS,
        "content-security-policy": "sandbox; default-src 'none'",
      },
    },
  },
  handlers: [
    {
      route: "/api/content/:id",
      method: "GET",
      handler: "./src/features/uploads/server/content-route.ts",
    },
    {
      route: "/dav",
      handler: "./src/features/dav/server/dav-route.ts",
    },
    {
      route: "/dav/**",
      handler: "./src/features/dav/server/dav-route.ts",
    },
    {
      route: "/api/zip",
      handler: "./src/features/downloads/server/zip-route.ts",
    },
  ],
});
