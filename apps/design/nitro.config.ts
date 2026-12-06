import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  compressPublicAssets: true,
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
  ],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
    // Option HTML shows in Design's own iframes. The handler sets its sandbox CSP.
    "/frame/**": {
      headers: {
        "x-frame-options": "SAMEORIGIN",
        "content-security-policy":
          "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'",
      },
    },
  },
});
