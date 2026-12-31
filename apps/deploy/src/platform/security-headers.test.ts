import { describe, expect, it } from "vitest";
import {
  CONTENT_SECURITY_POLICY,
  SECURITY_HEADERS,
} from "~/platform/security-headers";

import nitroConfig from "../../nitro.config";

function directive(name: string) {
  const entry = CONTENT_SECURITY_POLICY.split("; ").find((part) =>
    part.startsWith(`${name} `),
  );
  return entry?.split(" ").slice(1) ?? [];
}

describe("security headers", () => {
  it("sends every header on every route", () => {
    expect(nitroConfig.routeRules?.["/**"]?.headers).toEqual(SECURITY_HEADERS);
    expect(Object.keys(SECURITY_HEADERS).sort()).toEqual([
      "content-security-policy",
      "cross-origin-opener-policy",
      "permissions-policy",
      "referrer-policy",
      "strict-transport-security",
      "x-content-type-options",
      "x-frame-options",
    ]);
  });

  it("forbids framing, plugins and foreign forms", () => {
    expect(directive("frame-ancestors")).toEqual(["'none'"]);
    expect(directive("object-src")).toEqual(["'none'"]);
    expect(directive("base-uri")).toEqual(["'self'"]);
    expect(directive("form-action")).toEqual(["'self'"]);
    expect(SECURITY_HEADERS["x-frame-options"]).toBe("DENY");
  });

  it("allows Stripe.js, its frames and the report apps, and nothing else from outside", () => {
    expect(directive("script-src")).toContain("https://js.stripe.com");
    expect(directive("frame-src")).toEqual(
      expect.arrayContaining([
        "https://js.stripe.com",
        "https://hooks.stripe.com",
      ]),
    );
    expect(directive("connect-src")).toEqual(
      expect.arrayContaining([
        "'self'",
        "https://api.stripe.com",
        "https://monitor.soroi.dev",
        "https://issues.soroi.dev",
        "https://analytics.soroi.dev",
      ]),
    );
    expect(directive("default-src")).toEqual(["'self'"]);
    expect(directive("font-src")).not.toContain("https://fonts.gstatic.com");
    expect(CONTENT_SECURITY_POLICY).not.toContain("'unsafe-eval'");
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/(^|\s)\*(\s|;|$)/);
  });

  it("keeps HSTS for two years and a strict referrer policy", () => {
    expect(SECURITY_HEADERS["strict-transport-security"]).toMatch(
      /max-age=63072000/,
    );
    expect(SECURITY_HEADERS["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(SECURITY_HEADERS["x-content-type-options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["permissions-policy"]).toMatch(/camera=\(\)/);
  });
});
