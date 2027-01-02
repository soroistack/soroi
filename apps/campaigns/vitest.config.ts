import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts"],
    env: { BASE_URL: "http://campaigns.soroi.localhost:3295" },
    fileParallelism: false,
  },
});
