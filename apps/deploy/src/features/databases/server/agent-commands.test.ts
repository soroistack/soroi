import { describe, expect, it } from "vitest";
import {
  openPayload,
  sealPayload,
} from "~/features/databases/server/agent-commands";
import { createRateLimiter } from "~/features/databases/server/agent-rate-limit";
import { createEncryption } from "~/platform/encryption";

const box = createEncryption([`v1:${Buffer.alloc(32, 3).toString("base64")}`]);

describe("command payloads", () => {
  it("stores secret fields only encrypted, and opens them again", () => {
    const command = {
      type: "rotatePassword" as const,
      role: "app_admin",
      password: "a-very-secret-password-123",
    };
    const sealed = sealPayload(command, box);
    expect(JSON.stringify(sealed)).not.toContain("a-very-secret-password-123");
    expect(sealed).toMatchObject({ type: "rotatePassword", role: "app_admin" });
    expect(sealed).not.toHaveProperty("password");
    expect(typeof sealed.encryptedPassword).toBe("string");
    expect(openPayload(sealed, box)).toEqual(command);
  });

  it("refuses commands outside the protocol", () => {
    expect(() => sealPayload({ type: "shell" } as never, box)).toThrow();
  });
});

describe("rate limiter", () => {
  it("counts per key and window", () => {
    let now = 0;
    const take = createRateLimiter({
      limit: 2,
      windowMs: 1000,
      now: () => now,
    });
    expect([take("a"), take("a"), take("a"), take("b")]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    now = 1000;
    expect(take("a")).toBe(true);
  });
});
