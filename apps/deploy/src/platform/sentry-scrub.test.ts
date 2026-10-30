import { describe, expect, it } from "vitest";
import { generateToken } from "~/platform/encryption";
import { scrubSentryEvent, scrubText } from "~/platform/sentry-scrub";

describe("scrubSentryEvent", () => {
  it("filters secret keys at any depth", () => {
    const event = scrubSentryEvent({
      extra: {
        apiKey: "abc",
        nested: { password: "hunter2", encryptedToken: "x", ok: "keep" },
        headers: { authorization: "Bearer abc", cookie: "a=b", accept: "*/*" },
      },
    });
    expect(event.extra.apiKey).toBe("[Filtered]");
    expect(event.extra.nested).toEqual({
      password: "[Filtered]",
      encryptedToken: "[Filtered]",
      ok: "keep",
    });
    expect(event.extra.headers).toEqual({
      authorization: "[Filtered]",
      cookie: "[Filtered]",
      accept: "*/*",
    });
  });

  it("drops request bodies, cookies and query strings, and keeps only the user id", () => {
    const event = scrubSentryEvent({
      request: {
        url: "https://orbit.kaarel.dev/api/trpc/apps.setEnv",
        data: '{"DATABASE_URL":"postgres://a:b@c/d"}',
        cookies: { session: "x" },
        query_string: "code=abc",
      },
      user: { id: "u1", email: "a@b.c", ip_address: "1.2.3.4" },
    });
    expect(event.request).toEqual({
      url: "https://orbit.kaarel.dev/api/trpc/apps.setEnv",
      query_string: "[Filtered]",
    });
    expect(event.user).toEqual({ id: "u1" });
  });

  it("filters secrets inside messages", () => {
    const token = generateToken("oap");
    const text = scrubText(
      `failed with Bearer abc.def ${token} sk_live_123abc whsec_9 postgres://orbit:pa55@db:5432/orbit ghs_${"a".repeat(30)}`,
    );
    expect(text).not.toContain(token);
    expect(text).not.toContain("abc.def");
    expect(text).not.toContain("sk_live_123abc");
    expect(text).not.toContain("whsec_9");
    expect(text).not.toContain("pa55");
    expect(text).not.toContain("ghs_");
    expect(text).toContain("postgres://orbit:[Filtered]@db:5432/orbit");
  });

  it("filters exception values", () => {
    const event = scrubSentryEvent({
      exception: {
        values: [{ type: "Error", value: "Stripe said sk_test_abc is bad" }],
      },
    });
    expect(event.exception.values[0]?.value).toBe(
      "Stripe said [Filtered] is bad",
    );
  });
});
