import { defineConfig } from "nitro";

import { SECRETS_HEADERS } from "./src/platform/headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
  ],
  routeRules: { "/**": { headers: SECRETS_HEADERS } },
});
