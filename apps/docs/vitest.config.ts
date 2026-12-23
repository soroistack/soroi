import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts"],
    // Vite sets BASE_URL to "/" for its own use, which hides the app's BASE_URL from .env.test.
    env: { BASE_URL: "http://docs.soroi.localhost:3145" },
    fileParallelism: false,
  },
});
