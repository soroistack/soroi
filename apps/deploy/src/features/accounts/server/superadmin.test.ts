import { describe, expect, it } from "vitest";
import {
  SUPERADMIN_EMAIL,
  superadminAccess,
} from "~/features/accounts/server/superadmin";

const owner = { email: SUPERADMIN_EMAIL, emailVerified: true };
const googleSession = { method: "google", providerEmail: SUPERADMIN_EMAIL };
const production = { appEnv: "production" };

describe("superadminAccess", () => {
  it("lets the owner in with a Google session", () => {
    expect(
      superadminAccess({ user: owner, session: googleSession, ...production }),
    ).toEqual({ ok: true, devBypass: false });
  });

  it("matches the owner email in any letter case", () => {
    expect(
      superadminAccess({
        user: { ...owner, email: "KaarelOun@Gmail.com" },
        session: googleSession,
        ...production,
      }).ok,
    ).toBe(true);
  });

  it.each([
    ["a password session", { method: "password", providerEmail: null }],
    ["a GitHub session", { method: "github", providerEmail: null }],
    ["an e-mail link session", { method: "email_link", providerEmail: null }],
    ["an API token", { method: "token", providerEmail: null }],
  ])("refuses the owner in production with %s", (_, session) => {
    expect(superadminAccess({ user: owner, session, ...production })).toEqual({
      ok: false,
    });
  });

  it.each(["thief@gmail.com", null])(
    "refuses the owner's user with the Google account of %s",
    (providerEmail) => {
      expect(
        superadminAccess({
          user: owner,
          session: { method: "google", providerEmail },
          ...production,
        }),
      ).toEqual({ ok: false });
    },
  );

  it("refuses another Google user", () => {
    expect(
      superadminAccess({
        user: { email: "someone@gmail.com", emailVerified: true },
        session: googleSession,
        ...production,
      }),
    ).toEqual({ ok: false });
  });

  it("refuses an unverified owner email and a missing session", () => {
    expect(
      superadminAccess({
        user: { ...owner, emailVerified: false },
        session: googleSession,
        ...production,
      }),
    ).toEqual({ ok: false });
    expect(
      superadminAccess({ user: owner, session: null, ...production }),
    ).toEqual({ ok: false });
  });

  it("lets the owner in after a password sign-in in development only", () => {
    expect(
      superadminAccess({
        user: owner,
        session: { method: "password", providerEmail: null },
        appEnv: "development",
      }),
    ).toEqual({ ok: true, devBypass: true });
    expect(
      superadminAccess({
        user: owner,
        session: { method: "token", providerEmail: null },
        appEnv: "development",
      }),
    ).toEqual({ ok: false });
    expect(
      superadminAccess({
        user: owner,
        session: { method: "password", providerEmail: null },
        appEnv: "test",
      }),
    ).toEqual({ ok: false });
  });
});
