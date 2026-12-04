import { describe, expect, it } from "vitest";
import {
  hashPassword,
  verifyPassword,
} from "~/features/private/server/password";
import {
  signUnlockToken,
  unlockTokenFrom,
  verifyUnlockToken,
} from "~/features/private/server/unlock-token";

const secret = "x".repeat(40);
const actor = { userId: "u1", workspaceId: "w1" };
const now = new Date("2026-12-04T10:00:00Z");

describe("unlock token", () => {
  it("opens Private for its own person and workspace until it expires", () => {
    const token = signUnlockToken(secret, actor, now);
    expect(verifyUnlockToken(secret, token, actor, now)).toBe(true);
    expect(
      verifyUnlockToken(secret, token, { ...actor, userId: "u2" }, now),
    ).toBe(false);
    expect(
      verifyUnlockToken(secret, token, { ...actor, workspaceId: "w2" }, now),
    ).toBe(false);
    expect(
      verifyUnlockToken(secret, token, actor, new Date("2026-12-04T10:11:00Z")),
    ).toBe(false);
    expect(verifyUnlockToken("y".repeat(40), token, actor, now)).toBe(false);
  });

  it("refuses a token with a changed expiry", () => {
    const [userId, workspaceId, , signature] = signUnlockToken(
      secret,
      actor,
      now,
    ).split(".");
    expect(
      verifyUnlockToken(
        secret,
        `${userId}.${workspaceId}.9999999999.${signature}`,
        actor,
        now,
      ),
    ).toBe(false);
    expect(verifyUnlockToken(secret, "nonsense", actor, now)).toBe(false);
  });

  it("reads the cookie from a request", () => {
    const request = new Request("http://photos.test/", {
      headers: { cookie: "a=1; photos_private=t.o.k.en; b=2" },
    });
    expect(unlockTokenFrom(request)).toBe("t.o.k.en");
    expect(unlockTokenFrom(new Request("http://photos.test/"))).toBeNull();
  });
});

describe("Private password", () => {
  it("accepts only the password it was made from", async () => {
    const stored = await hashPassword("kitten-42");
    expect(await verifyPassword("kitten-42", stored)).toBe(true);
    expect(await verifyPassword("kitten-43", stored)).toBe(false);
    expect(await verifyPassword("kitten-42", "broken")).toBe(false);
  });
});
