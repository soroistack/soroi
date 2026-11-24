import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Database tests need bun:sqlite. `bun test` runs them.
    exclude: ["src/**/*.bun.test.ts"],
    environment: "node",
  },
});
