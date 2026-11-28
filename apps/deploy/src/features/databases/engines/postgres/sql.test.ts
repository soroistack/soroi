import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  generatePassword,
  scramSha256Verifier,
} from "~/features/databases/engines/postgres/scram";
import {
  alterRolePasswordStatement,
  countRowsQuery,
  createDatabaseStatement,
  createRoleStatement,
  grantDatabaseStatements,
  minorUpgradeSteps,
  quoteIdent,
  quoteLiteral,
  roleExistsQuery,
} from "~/features/databases/engines/postgres/sql";

describe("quoting", () => {
  it("quotes safe identifiers and refuses anything else", () => {
    expect(quoteIdent("app_admin")).toBe('"app_admin"');
    expect(quoteIdent("user")).toBe('"user"');
    for (const bad of [
      'a"b',
      "Upper",
      "x; DROP TABLE y",
      "",
      "1abc",
      "a".repeat(64),
    ]) {
      expect(() => quoteIdent(bad)).toThrow();
    }
  });

  it("doubles quotes in literals and refuses NUL", () => {
    expect(quoteLiteral("it's")).toBe("'it''s'");
    expect(quoteLiteral("a\\b")).toBe("'a\\b'");
    expect(() => quoteLiteral("a\0b")).toThrow();
    expect(roleExistsQuery("x'; drop role postgres; --")).toBe(
      "SELECT count(*) FROM pg_roles WHERE rolname = 'x''; drop role postgres; --'",
    );
  });

  it("quotes catalog names in row counts", () => {
    expect(countRowsQuery("public", 'odd"name')).toBe(
      'SELECT count(*) FROM "public"."odd""name"',
    );
  });
});

describe("statements", () => {
  const verifier = scramSha256Verifier("correct-horse-battery-staple");

  it("creates non-superuser roles with a SCRAM verifier, never a plain password", () => {
    const sql = createRoleStatement({
      role: "app_admin",
      verifier,
      createDb: true,
      createRole: true,
    });
    expect(sql).toMatch(
      /^CREATE ROLE "app_admin" WITH LOGIN NOSUPERUSER NOREPLICATION NOBYPASSRLS CREATEDB CREATEROLE PASSWORD 'SCRAM-SHA-256\$4096:/,
    );
    expect(sql).not.toContain("correct-horse");
    expect(() =>
      createRoleStatement({
        role: "x",
        verifier: "plain-password",
        createDb: false,
        createRole: false,
      }),
    ).toThrow(/SCRAM/);
    expect(() => alterRolePasswordStatement("x", "md5abc")).toThrow(/SCRAM/);
    expect(alterRolePasswordStatement("x", verifier)).toContain(
      'ALTER ROLE "x" WITH PASSWORD \'SCRAM-SHA-256$',
    );
  });

  it("creates databases and grants", () => {
    expect(createDatabaseStatement("app", "app_admin")).toBe(
      'CREATE DATABASE "app" OWNER "app_admin"',
    );
    expect(grantDatabaseStatements("app", "reader")).toEqual([
      'GRANT ALL PRIVILEGES ON DATABASE "app" TO "reader"',
    ]);
  });

  it("upgrades minor versions of the installed major only", () => {
    const steps = minorUpgradeSteps("17");
    expect(steps[1]).toContain("--only-upgrade");
    expect(steps[1]).toContain("postgresql-17");
    expect(steps.at(-1)).toEqual(["pg_ctlcluster", "17", "main", "restart"]);
    expect(() => minorUpgradeSteps("17; reboot")).toThrow();
  });
});

describe("scramSha256Verifier", () => {
  // RFC 7677 section 3: user "user", password "pencil".
  it("matches the RFC 7677 test vector", () => {
    const verifier = scramSha256Verifier("pencil", {
      salt: Buffer.from("W22ZaJ0SNY7soEsUEjb6gQ==", "base64"),
    });
    const match = /^SCRAM-SHA-256\$4096:([^$]+)\$([^:]+):(.+)$/.exec(verifier);
    expect(match?.[1]).toBe("W22ZaJ0SNY7soEsUEjb6gQ==");
    const storedKey = Buffer.from(match?.[2] ?? "", "base64");
    const serverKey = Buffer.from(match?.[3] ?? "", "base64");
    const nonce = "rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0";
    const authMessage = `n=user,r=rOprNGfwEbeRWgbNEkqO,r=${nonce},s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096,c=biws,r=${nonce}`;
    const serverSignature = createHmac("sha256", serverKey)
      .update(authMessage)
      .digest("base64");
    expect(serverSignature).toBe(
      "6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=",
    );
    const clientSignature = createHmac("sha256", storedKey)
      .update(authMessage)
      .digest();
    const proof = Buffer.from(
      "dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=",
      "base64",
    );
    const clientKey = Buffer.from(
      proof.map((byte, index) => byte ^ (clientSignature[index] ?? 0)),
    );
    expect(
      createHash("sha256").update(clientKey).digest().equals(storedKey),
    ).toBe(true);
  });

  it("uses a fresh salt and refuses non-ASCII passwords", () => {
    expect(scramSha256Verifier("same-password")).not.toBe(
      scramSha256Verifier("same-password"),
    );
    expect(() => scramSha256Verifier("pässword")).toThrow();
    expect(generatePassword()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
