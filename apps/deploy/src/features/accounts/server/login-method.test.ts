import { describe, expect, it } from "vitest";
import {
  googleVerifiedEmail,
  loginMethodOf,
  sessionLoginFields,
} from "~/features/accounts/server/login-method";

const CLIENT_ID = "123.apps.googleusercontent.com";

function idToken(claims: Record<string, unknown>) {
  const part = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "RS256" })}.${part(claims)}.signature`;
}

const validClaims = {
  iss: "https://accounts.google.com",
  aud: CLIENT_ID,
  sub: "google-sub-1",
  email: "KaarelOun@gmail.com",
  email_verified: true,
};

describe("loginMethodOf", () => {
  it("reads the provider from the OAuth callback", () => {
    expect(
      loginMethodOf({ path: "/callback/:id", params: { id: "google" } }),
    ).toBe("google");
    expect(
      loginMethodOf({ path: "/callback/:id", params: { id: "github" } }),
    ).toBe("github");
  });

  it("marks email sign-in, sign-up and verification as email", () => {
    for (const path of ["/sign-in/email", "/sign-up/email", "/verify-email"]) {
      expect(loginMethodOf({ path })).toBe("email");
    }
  });

  it("does not trust an ID token posted to /sign-in/social or an unknown path", () => {
    expect(
      loginMethodOf({ path: "/sign-in/social", params: { id: "google" } }),
    ).toBeNull();
    expect(loginMethodOf(null)).toBeNull();
  });
});

describe("googleVerifiedEmail", () => {
  const account = (claims: Record<string, unknown>) => ({
    accountId: "google-sub-1",
    idToken: idToken(claims),
  });

  it("returns the verified email in lower case", () => {
    expect(googleVerifiedEmail(account(validClaims), CLIENT_ID)).toBe(
      "kaareloun@gmail.com",
    );
  });

  it.each([
    ["an unverified email", { email_verified: false }],
    ["another client", { aud: "other.apps.googleusercontent.com" }],
    ["another issuer", { iss: "https://evil.example" }],
    ["another Google account", { sub: "google-sub-2" }],
    ["no email", { email: undefined }],
  ])("refuses %s", (_, change) => {
    expect(
      googleVerifiedEmail(account({ ...validClaims, ...change }), CLIENT_ID),
    ).toBeNull();
  });

  it("refuses a missing or broken token", () => {
    expect(
      googleVerifiedEmail(
        { accountId: "google-sub-1", idToken: null },
        CLIENT_ID,
      ),
    ).toBeNull();
    expect(
      googleVerifiedEmail(
        { accountId: "google-sub-1", idToken: "not-a-jwt" },
        CLIENT_ID,
      ),
    ).toBeNull();
  });
});

describe("sessionLoginFields", () => {
  const deps = {
    googleClientId: CLIENT_ID,
    latestGoogleAccount: () =>
      Promise.resolve({
        accountId: "google-sub-1",
        idToken: idToken(validClaims),
      }),
  };

  it("stores Google's verified email for a Google sign-in", async () => {
    expect(
      await sessionLoginFields(
        "user-1",
        { path: "/callback/:id", params: { id: "google" } },
        deps,
      ),
    ).toEqual({ loginMethod: "google", loginEmail: "kaareloun@gmail.com" });
  });

  it("stores no email for a password sign-in", async () => {
    expect(
      await sessionLoginFields("user-1", { path: "/sign-in/email" }, deps),
    ).toEqual({ loginMethod: "email", loginEmail: null });
  });
});
