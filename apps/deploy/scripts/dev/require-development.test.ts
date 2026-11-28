import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { requireDevelopment } from "./require-development";

describe("dev seeds", () => {
  it("run only with APP_ENV=development", () => {
    expect(() => requireDevelopment("development")).not.toThrow();
    for (const appEnv of ["production", "test", ""]) {
      expect(() => requireDevelopment(appEnv)).toThrow(/APP_ENV=development/);
    }
  });

  it.each(["seed-apps.ts", "seed-databases.ts"])(
    "%s checks APP_ENV before it reads or writes the database",
    (file) => {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      const main = source.slice(source.indexOf("async function main()"));
      const guard = main.indexOf("requireDevelopment(env.APP_ENV)");
      expect(guard).toBeGreaterThan(0);
      expect(guard).toBeLessThan(main.indexOf("db."));
    },
  );
});
