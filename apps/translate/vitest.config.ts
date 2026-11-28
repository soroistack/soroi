import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts", "cli/**/*.test.ts", "overlay/**/*.test.ts"],
    environment: "node",
    // Vitest sets BASE_URL to Vite's base path "/". The app uses the name for its own URL.
    env: { BASE_URL: "http://translate.soroi.localhost:3055" },
    // Database tests share one database, so files run one at a time.
    fileParallelism: false,
  },
});
