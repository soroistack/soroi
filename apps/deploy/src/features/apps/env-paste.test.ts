import { describe, expect, it } from "vitest";
import { parseEnvPaste } from "~/features/apps/env-paste";

describe("parseEnvPaste", () => {
  it("reads a typical .env file", () => {
    const { vars, problems } = parseEnvPaste(
      [
        "# Database",
        "DATABASE_URL=postgres://app:pw@localhost:5432/app",
        "export NODE_ENV=production",
        'GREETING="hello # not a comment"',
        "SECRET='a=b=c'",
        "TZ=Europe/Tallinn # local time",
        "",
      ].join("\n"),
    );
    expect(vars).toEqual({
      DATABASE_URL: "postgres://app:pw@localhost:5432/app",
      NODE_ENV: "production",
      GREETING: "hello # not a comment",
      SECRET: "a=b=c",
      TZ: "Europe/Tallinn",
    });
    expect(problems).toEqual([]);
  });

  it("skips PORT and bad lines, and never repeats a value in a problem", () => {
    const { vars, problems } = parseEnvPaste(
      "PORT=3001\nlower-case=top-secret-value\njust text\nOK=1",
    );
    expect(vars).toEqual({ OK: "1" });
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/Line 1: PORT is skipped/);
    expect(problems.join(" ")).not.toContain("top-secret-value");
  });
});
