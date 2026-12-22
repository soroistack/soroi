import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) },
    // Node has no Expo modules, so the tests load the browser versions of our files.
    extensions: [".web.ts", ".ts", ".tsx", ".js"],
  },
  test: { include: ["src/**/*.test.ts"] },
});
