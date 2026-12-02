import { tmpdir } from "node:os";
import { join } from "node:path";
import tsConfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsConfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["src/**/*.test.ts"],
    // Test-only values. The identity database is never opened by the tests.
    env: {
      BASE_URL: "http://errors.soroi.localhost:3060",
      DATABASE_PATH: join(tmpdir(), `soroi-errors-test-${process.pid}.db`),
      IDENTITY_DATABASE_URL: "postgres://localhost:5432/soroi_test",
      AUTH_SECRET: "test-only-secret-never-use-it-outside-tests",
    },
  },
});
