import { defineConfig } from "nitro";

import { SECURITY_HEADERS } from "../../packages/suite/src/security-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
    "./server-plugins/encryption.ts",
    "./server-plugins/receiver.ts",
    "./server-plugins/imports.ts",
  ],
  routeRules: {
    "/**": { headers: SECURITY_HEADERS },
    // These two answer with stricter headers of their own. A rule here would replace them.
    "/api/mail-html/**": { headers: false as never },
    "/api/attachment/**": { headers: false as never },
  },
  handlers: [
    {
      route: "/api/mail-html/:id",
      method: "GET",
      handler: "./src/features/mail-html/server/mail-html-route.ts",
    },
    {
      route: "/api/attachment/:id/:part",
      method: "GET",
      handler: "./src/features/attachments/server/attachment-route.ts",
    },
  ],
});
