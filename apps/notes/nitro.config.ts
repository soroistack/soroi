import { defineConfig } from "nitro";

export default defineConfig({
  scanDirs: ["."],
  handlers: [
    {
      route: "/files/:id",
      method: "GET",
      handler: "./src/features/files/server/file-route.ts",
    },
  ],
});
