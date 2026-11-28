import { defineConfig } from "nitro";

export default defineConfig({
  scanDirs: ["."],
  handlers: [
    {
      route: "/api/assets/:id",
      method: "GET",
      handler: "./src/features/assets/server/asset-route.ts",
    },
  ],
});
