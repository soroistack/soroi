import { expect, test } from "vitest";
import { parseServerEnv } from "~/platform/env-schema";

const required = {
  DATABASE_URL: "postgres://localhost:5432/soroi_analytics",
  IDENTITY_DATABASE_URL: "postgres://localhost:5432/soroi",
  AUTH_SECRET: "x".repeat(32),
};

test("BASE_URL is read and loses its trailing slash", () => {
  const env = parseServerEnv({
    ...required,
    BASE_URL: "https://analytics.soroi.dev/",
  });
  expect(env.BASE_URL).toBe("https://analytics.soroi.dev");
});

test("BASE_URL falls back to the old GLANCE_URL", () => {
  const env = parseServerEnv({
    ...required,
    GLANCE_URL: "https://glance.kaarel.dev",
  });
  expect(env.BASE_URL).toBe("https://glance.kaarel.dev");
});

test("BASE_URL wins over GLANCE_URL", () => {
  const env = parseServerEnv({
    ...required,
    BASE_URL: "https://analytics.soroi.dev",
    GLANCE_URL: "https://glance.kaarel.dev",
  });
  expect(env.BASE_URL).toBe("https://analytics.soroi.dev");
});

test("BASE_URL defaults to the local dev address", () => {
  expect(parseServerEnv(required).BASE_URL).toBe(
    "http://analytics.soroi.localhost:3014",
  );
});
