import { describe, expect, it } from "vitest";
import { alertEmail, NO_CONTEXT } from "~/features/audit/server/alert-email";
import {
  isSecretKey,
  redactSecrets,
} from "~/features/audit/server/record-event";
import { alertTitle } from "~/features/audit/server/security-alerts";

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

  it("alerts on a guarded env, DNS or database change, not on a new plain one", () => {
    const guarded = (operation: string) => {
      const row = executed("user", operation);
      return { ...row, details: { ...row.details, sensitive: "Why" } };
    };
    for (const [operation, title] of [
      ["app.set_env", "Environment variables changed"],
      ["dns_record.set", "DNS record changed"],
      ["database.set_public_access", "Database opened to the internet"],
    ] as const) {
      expect(alertTitle(guarded(operation))).toBe(title);
      expect(alertTitle(executed("user", operation))).toBeNull();
    }
    expect(alertTitle(guarded("app.update_settings"))).toBeNull();
  });

  it("names the old and new approval level", () => {
    const text = JSON.stringify(
      alertEmail(
        {
          actorType: "user",
          actorId: "u1",
          type: "workspace.approval_level_changed",
          subjectType: "workspace",
          subjectLabel: "Kaarel",
          details: { from: "all_2fa", to: "all" },
        },
        "Approval level changed",
        { ...NO_CONTEXT, personName: "Kaarel" },
        at,
        base,
      ).body,
    );
    expect(text).toContain('["Before","All + 2FA"]');
    expect(text).toContain('["Now","All"]');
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

  const at = new Date("2026-12-28T10:36:01Z");
  const base = "https://deploy.example";
  const shop = {
    id: "a1",
    name: "shop",
    slug: "shop",
    domains: [
      { domain: "shop.ee", status: "error", statusMessage: "No answer." },
    ],
  };
  const blog = {
    id: "a2",
    name: "blog",
    slug: "blog",
    domains: [{ domain: "blog.ee", status: "active", statusMessage: null }],
  };
  const silent = (details: Record<string, string>) => ({
    actorType: "system" as const,
    type: "agent.disconnected" as const,
    subjectType: "server" as const,
    subjectId: "s1",
    subjectLabel: "apps-fsn-1",
    details: { lastHeartbeatAt: "2026-12-28T10:24:01Z", ...details },
  });

  it("says since when a server is silent and links it and its apps", () => {
    const { body } = alertEmail(
      silent({}),
      "Server went silent",
      { ...NO_CONTEXT, apps: [shop, blog] },
      at,
      base,
    );
    expect(body[0]).toContain("12 min ago");
    expect(body).toContain("1 of the 2 sites on it do not answer.");
    expect(body).toContainEqual({
      list: [
        { label: "shop", url: `${base}/apps/a1`, note: "shop.ee. No answer." },
        { label: "blog", url: `${base}/apps/a2`, note: "blog.ee" },
      ],
    });
    expect(body).toContainEqual({
      button: "Open the server",
      url: `${base}/servers/s1`,
    });
  });

  it("does not blame the server when Soroi Deploy itself was down", () => {
    const text = JSON.stringify(
      alertEmail(
        silent({ deployStartedAt: "2026-12-28T10:35:50Z" }),
        "Server went silent",
        { ...NO_CONTEXT, apps: [shop] },
        at,
        base,
      ).body,
    );
    expect(text).toContain("probably Soroi Deploy was down");
    expect(text).not.toContain("do not answer");
    expect(text).not.toContain("No answer.");
  });

  it("names the person and what the change did, never a user id", () => {
    const text = JSON.stringify(
      alertEmail(
        executed("user", "app.connect_ci"),
        "Deploy token created",
        {
          ...NO_CONTEXT,
          personName: "Kaarel",
          effects: ["Make a new deploy token"],
        },
        at,
        base,
      ).body,
    );
    expect(text).toContain('["By","Kaarel"]');
    expect(text).toContain("Make a new deploy token");
    expect(text).toContain(`${base}/approvals/p1`);
    expect(text).not.toContain("u1");
  });
});
