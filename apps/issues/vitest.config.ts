import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
    // Vite sets BASE_URL to "/" for its own use, which hides the app's BASE_URL from .env.test.
    env: { BASE_URL: "http://issues.soroi.localhost:3017" },
  },
});
