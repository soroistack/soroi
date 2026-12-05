import { defineConfig } from "nitro";

import { MAP_HEADERS } from "./server-plugins/map-headers";

export default defineConfig({
  scanDirs: ["."],
  plugins: ["./server-plugins/security-headers.ts"],
  routeRules: { "/**": { headers: MAP_HEADERS } },
  // Plain Nitro routes: in dev, Nitro hands requests without an explicit route to Vite.
  handlers: [
    {
      route: "/tiles/:z/:x/:y",
      method: "GET",
      handler: "./src/features/tiles/server/tile-route.ts",
    },
    {
      route: "/world-tiles/:z/:x/:y",
      method: "GET",
      handler: "./src/features/tiles/server/world-tile-route.ts",
    },
    {
      route: "/fonts/:stack/:range",
      method: "GET",
      handler: "./src/features/tiles/server/font-route.ts",
    },
  ],
});
