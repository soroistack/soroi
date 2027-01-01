import { defineConfig } from "nitro";

import { MEET_HEADERS } from "./src/platform/headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/forget-words.ts",
  ],
  routeRules: { "/**": { headers: MEET_HEADERS } },
});
