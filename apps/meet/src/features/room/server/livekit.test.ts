import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signLiveKitToken } from "~/features/room/server/livekit";

const keys = { apiKey: "key", apiSecret: "secret-secret-secret-secret-1234" };

function decode(part: string) {
  return JSON.parse(Buffer.from(part, "base64url").toString()) as Record<
    string,
    unknown
  >;
}

describe("LiveKit tokens", () => {
  it("signs a join token with HS256 and LiveKit's claims", () => {
    const now = Date.UTC(2026, 11, 9, 12);
    const token = signLiveKitToken(
      keys,
      {
        identity: "guest-ab12",
        name: "Gus",
        metadata: '{"guest":true}',
        ttlSeconds: 600,
        video: { room: "room-1", roomJoin: true },
      },
      now,
    );
    const [header, payload, signature] = token.split(".") as [
      string,
      string,
      string,
    ];
    expect(decode(header)).toEqual({ alg: "HS256", typ: "JWT" });
    expect(decode(payload)).toEqual({
      iss: "key",
      sub: "guest-ab12",
      name: "Gus",
      metadata: '{"guest":true}',
      nbf: now / 1000,
      exp: now / 1000 + 600,
      video: { room: "room-1", roomJoin: true },
    });
    expect(signature).toBe(
      createHmac("sha256", keys.apiSecret)
        .update(`${header}.${payload}`)
        .digest("base64url"),
    );
  });
});
