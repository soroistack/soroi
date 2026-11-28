import { describe, expect, it } from "vitest";
import {
  connectionSnippets,
  connectionString,
  PASSWORD_PLACEHOLDER,
} from "~/features/databases/connection-snippets";

const parts = {
  host: "10.0.0.5",
  port: 5432,
  database: "app",
  user: "app_admin",
  password: "p@ss/w'rd",
};

describe("connectionString", () => {
  it("encodes the password and requires TLS", () => {
    expect(connectionString(parts)).toBe(
      "postgresql://app_admin:p%40ss%2Fw'rd@10.0.0.5:5432/app?sslmode=require",
    );
  });

  it("masks the password", () => {
    expect(connectionString(parts, { mask: true })).toBe(
      "postgresql://app_admin:•••@10.0.0.5:5432/app?sslmode=require",
    );
  });

  it("uses a placeholder without a password", () => {
    expect(connectionString({ ...parts, password: null })).toContain(
      `app_admin:${PASSWORD_PLACEHOLDER}@`,
    );
  });
});

describe("connectionSnippets", () => {
  const snippets = Object.fromEntries(
    connectionSnippets(parts).map((snippet) => [snippet.key, snippet.code]),
  );

  it("offers psql, Node, Prisma, PHP and Python", () => {
    expect(Object.keys(snippets)).toEqual([
      "psql",
      "node",
      "prisma",
      "php",
      "python",
    ]);
  });

  it("keeps sslmode out of the node-postgres URL and turns off the certificate check", () => {
    expect(snippets.node).not.toContain("sslmode");
    expect(snippets.node).toContain("rejectUnauthorized: false");
  });

  it("escapes quotes in the PHP password", () => {
    expect(snippets.php).toContain("'p@ss/w\\'rd'");
    expect(snippets.php).toContain("sslmode=require");
  });

  it("sets DATABASE_URL for Prisma", () => {
    expect(snippets.prisma).toBe(
      'DATABASE_URL="postgresql://app_admin:p%40ss%2Fw\'rd@10.0.0.5:5432/app?sslmode=require"',
    );
  });
});
