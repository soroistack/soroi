import { expect, test } from "vitest";
import { openShare } from "~/features/shares/open-share";
import { newKey, seal } from "~/features/vault/server/crypto";

test("the browser opens what the server sealed", async () => {
  const key = newKey();
  const payload = {
    kind: "login",
    name: "Stripe",
    url: null,
    username: "ops",
    fields: { password: "pä$$" },
  };
  const sealed = seal(key, JSON.stringify(payload), "share:abc123");
  await expect(
    openShare(sealed, key.toString("base64url"), "abc123"),
  ).resolves.toEqual(payload);
});

test("a wrong share id does not open", async () => {
  const key = newKey();
  const sealed = seal(key, "{}", "share:abc123");
  await expect(
    openShare(sealed, key.toString("base64url"), "other"),
  ).rejects.toThrow();
});
