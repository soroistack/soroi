import { describe, expect, it } from "vitest";
import {
  isSecretKey,
  redactSecrets,
} from "~/features/audit/server/record-event";
import {
  alertEmail,
  alertTitle,
} from "~/features/audit/server/security-alerts";

describe("isSecretKey", () => {
  it.each([
    "token",
    "hetznerToken",
    "access_token",
    "password",
    "rootPassword",
    "secret",
    "clientSecret",
    "apiKey",
    "api_key",
    "API-KEY",
    "encryptedToken",
    "encrypted_password",
    "privateKey",
    "authorization",
    "Cookie",
    "cipherPass",
  ])("treats %s as secret", (key) => {
    expect(isSecretKey(key)).toBe(true);
  });

  it.each(["tokenId", "name", "planId", "secretary", "keyId", "passwordSet"])(
    "keeps %s",
    (key) => {
      expect(isSecretKey(key)).toBe(false);
    },
  );
});

describe("redactSecrets", () => {
  it("strips secret keys at every level, in objects and arrays", () => {
    expect(
      redactSecrets({
        name: "web-1",
        token: "hcloud-abc",
        server: {
          rootPassword: "hunter2",
          labels: { env: "prod" },
          volumes: [{ id: 1, encryptedKey: "v1:x" }],
        },
        tokenId: "t1",
      }),
    ).toEqual({
      name: "web-1",
      server: { labels: { env: "prod" }, volumes: [{ id: 1 }] },
      tokenId: "t1",
    });
  });

  it("returns JSON values only", () => {
    expect(
      redactSecrets({
        at: new Date("2026-10-29T10:00:00.000Z"),
        big: 10n,
        missing: undefined,
        fn: () => 1,
      }),
    ).toEqual({ at: "2026-10-29T10:00:00.000Z", big: "10" });
  });

  it("does not leak a secret anywhere in the output", () => {
    const output = JSON.stringify(
      redactSecrets({
        a: [{ b: { c: { apiKey: "SUPER-SECRET" } } }],
        password: "SUPER-SECRET",
      }),
    );
    expect(output).not.toContain("SUPER-SECRET");
  });

  it("stops at a fixed depth", () => {
    let deep: Record<string, unknown> = { password: "x" };
    for (let i = 0; i < 20; i++) deep = { next: deep };
    expect(JSON.stringify(redactSecrets(deep))).not.toContain("password");
  });
});

describe("security alerts", () => {
  const executed = (actorType: "user" | "mcp", operation: string) => ({
    actorType,
    actorId: "u1",
    actorLabel: actorType === "mcp" ? "MCP token c1 (Claude Code)" : null,
    type: "operation.executed" as const,
    subjectType: "app" as const,
    subjectLabel: "shop",
    details: { planId: "p1", operation, summary: "Deploy shop" },
  });

  it("alerts on changes to who can get in, not on a new app or a deploy", () => {
    expect(alertTitle(executed("user", "firewall.setRules"))).toBe(
      "Firewall rules changed",
    );
    expect(alertTitle(executed("mcp", "server.create"))).toBe("Server added");
    expect(alertTitle(executed("mcp", "app.create"))).toBeNull();
    expect(alertTitle(executed("user", "app.deploy"))).toBeNull();
    expect(
      alertTitle({
        ...executed("mcp", "server.create"),
        type: "operation.planned",
      }),
    ).toBeNull();
  });

  it("alerts only on SSH logins with a reason", () => {
    const login = {
      actorType: "system" as const,
      type: "server.ssh_login" as const,
      subjectType: "server" as const,
      subjectLabel: "apps-fsn-1",
    };
    expect(alertTitle({ ...login, details: { user: "root" } })).toBeNull();
    expect(
      alertTitle({ ...login, details: { reason: "with a new key" } }),
    ).toBe("SSH login with a new key");
  });

  it("names the event, subject, workspace, actor and where it came from", () => {
    expect(
      alertEmail(
        {
          actorType: "system",
          type: "server.ssh_login",
          subjectType: "server",
          subjectLabel: "apps-fsn-1",
          workspaceId: "w1",
          details: { user: "root", from: "203.0.113.7", nested: { a: 1 } },
        },
        "SSH login",
        "Kaarel",
        new Date("2026-12-21T10:05:30Z"),
      ),
    ).toEqual({
      subject: "SSH login: apps-fsn-1",
      mark: "apps-fsn-1",
      body: [
        {
          facts: [
            ["Workspace", "Kaarel"],
            ["By", "system"],
            ["User", "root"],
            ["From", "203.0.113.7"],
            ["Time", "2026-12-21 10:05 UTC"],
          ],
        },
      ],
    });
  });
});
