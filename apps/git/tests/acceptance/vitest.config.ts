import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["harness/global-setup.ts"],
    // Every file starts its own server, so files run in parallel. Tests inside a file run in order.
    pool: "forks",
    poolOptions: { forks: { minForks: 1, maxForks: Number(process.env.ACCEPTANCE_WORKERS ?? 4) } },
    fileParallelism: true,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    teardownTimeout: 30_000,
    reporters: ["default"],
  },
});
