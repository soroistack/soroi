import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: ["./server-plugins/security-headers.ts"],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
    // The document page shows the file in a frame of this app.
    "/api/documents/**": {
      headers: {
        ...SECURITY_HEADERS,
        "x-frame-options": "SAMEORIGIN",
        "content-security-policy":
          "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
      },
    },
  },
});
