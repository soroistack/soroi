import { defineConfig } from "nitro";

import { MAP_HEADERS } from "./server-plugins/map-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: [
    "./server-plugins/security-headers.ts",
    "./server-plugins/errors.ts",
  ],
  routeRules: { "/**": { headers: MAP_HEADERS } },
  // Plain Nitro routes: in dev, Nitro hands requests without an explicit route to Vite.
  handlers: [
    {
      route: "/fonts/:stack/:range",
      method: "GET",
      handler: "./src/features/fonts/server/font-route.ts",
    },
  ],
});
