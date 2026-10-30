import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "./src/platform/security-headers";

export default defineConfig({
  experimental: { tasks: true },
  plugins: [
    "./server-plugins/exit-on-shutdown.ts",
    "./server-plugins/sentry.ts",
    "./server-plugins/security-headers.ts",
    "./server-plugins/background-jobs.ts",
  ],
  scanDirs: ["."],
  // ops/deploy.sh builds into a second folder and swaps it in, so the live build stays whole.
  output: { dir: process.env.ORBIT_BUILD_DIR || ".output" },
  scheduledTasks: {},
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
  },
});
