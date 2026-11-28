import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: [
            "src/**/*.test.ts",
            "src/**/*.test.tsx",
            "agent/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
          exclude: ["src/**/*.db.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          // Database tests share one database, so their files run one at a time.
          name: "db",
          include: ["src/**/*.db.test.ts"],
          environment: "node",
          fileParallelism: false,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          // Each file starts its own containers. One at a time keeps memory use low.
          fileParallelism: false,
          testTimeout: 300_000,
          hookTimeout: 300_000,
        },
      },
    ],
  },
});
