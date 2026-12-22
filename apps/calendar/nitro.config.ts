import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/encryption.ts",
    "./server-plugins/feeds.ts",
  ],
  routeRules: { "/**": { headers: SECURITY_HEADERS } },
});
