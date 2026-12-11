import { describe, expect, it } from "vitest";
import {
  signWebhook,
  verifyWebhook,
} from "~/features/email/server/webhook-signature";

const secret = "whsec_dGVzdC1vbmx5LXdlYmhvb2stc2VjcmV0LTEyMzQ1";
const body = '{"type":"email.received","data":{"email_id":"e1"}}';
const now = 1_765_000_000_000;
const seconds = Math.floor(now / 1000);

function headers(signature: string, timestamp = seconds) {
  return new Headers({
    "svix-id": "msg_1",
    "svix-timestamp": String(timestamp),
    "svix-signature": signature,
  });
}

describe("webhook signatures", () => {
  it("accepts a correct signature, also among several", () => {
    const signature = signWebhook(secret, "msg_1", seconds, body);
    expect(verifyWebhook(secret, headers(signature), body, now)).toBe(true);
    expect(
      verifyWebhook(secret, headers(`v1,AAAA ${signature}`), body, now),
    ).toBe(true);
  });

  it("refuses a changed body, another secret and an old timestamp", () => {
    const signature = signWebhook(secret, "msg_1", seconds, body);
    expect(verifyWebhook(secret, headers(signature), `${body} `, now)).toBe(
      false,
    );
    expect(verifyWebhook("whsec_b3RoZXI=", headers(signature), body, now)).toBe(
      false,
    );
    const old = signWebhook(secret, "msg_1", seconds - 600, body);
    expect(verifyWebhook(secret, headers(old, seconds - 600), body, now)).toBe(
      false,
    );
    expect(verifyWebhook(secret, new Headers(), body, now)).toBe(false);
  });
});
