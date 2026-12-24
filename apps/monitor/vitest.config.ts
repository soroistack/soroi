import { tmpdir } from "node:os";
import { join } from "node:path";
import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts"],
    // Test-only values. The uptime tests use the Postgres test database (`pnpm db:migrate:test`).
    env: {
      BASE_URL: "http://monitor.soroi.localhost:3060",
      DATABASE_PATH: join(tmpdir(), `soroi-monitor-test-${process.pid}.db`),
      POSTGRES_URL: "postgres://localhost:5432/soroi_monitor_test",
      AUTH_SECRET: "test-only-secret-never-use-it-outside-tests",
    },
    fileParallelism: false,
  },
});
