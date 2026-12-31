import { describe, expect, it } from "vitest";
import { generateToken } from "~/platform/encryption";
import { scrubReport, scrubText } from "~/platform/report-scrub";

describe("scrubReport", () => {
  it("filters secret keys at any depth", () => {
    const event = scrubReport({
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

  it("filters secrets inside messages", () => {
    const token = generateToken("oap");
    const text = scrubText(
      `failed with Bearer abc.def ${token} sk_live_123abc whsec_9 postgres://dokkr:pa55@db:5432/dokkr ghs_${"a".repeat(30)}`,
    );
    expect(text).not.toContain(token);
    expect(text).not.toContain("abc.def");
    expect(text).not.toContain("sk_live_123abc");
    expect(text).not.toContain("whsec_9");
    expect(text).not.toContain("pa55");
    expect(text).not.toContain("ghs_");
    expect(text).toContain("postgres://dokkr:[Filtered]@db:5432/dokkr");
  });

  it("filters exception values", () => {
    const event = scrubReport({
      exception: { type: "Error", message: "Stripe said sk_test_abc is bad" },
    });
    expect(event.exception.message).toBe("Stripe said [Filtered] is bad");
  });
});
