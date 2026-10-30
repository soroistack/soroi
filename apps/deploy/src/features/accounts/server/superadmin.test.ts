import { describe, expect, it } from "vitest";
import {
  SUPERADMIN_EMAIL,
  superadminAccess,
} from "~/features/accounts/server/superadmin";

const owner = { email: SUPERADMIN_EMAIL, emailVerified: true };
const googleSession = { loginMethod: "google", loginEmail: SUPERADMIN_EMAIL };
const production = { appEnv: "production", googleConfigured: true };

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
    ["a password session", { loginMethod: "email", loginEmail: null }],
    ["a GitHub session", { loginMethod: "github", loginEmail: null }],
    ["a session from before the login method was stored", {}],
    [
      "a Google session whose token named another email",
      { loginMethod: "google", loginEmail: "someone@gmail.com" },
    ],
    [
      "a Google session without a verified email",
      { loginMethod: "google", loginEmail: null },
    ],
  ])("refuses the owner with %s", (_, session) => {
    expect(superadminAccess({ user: owner, session, ...production })).toEqual({
      ok: false,
    });
  });

  it("refuses another Google user", () => {
    expect(
      superadminAccess({
        user: { email: "someone@gmail.com", emailVerified: true },
        session: { loginMethod: "google", loginEmail: "someone@gmail.com" },
        ...production,
      }),
    ).toEqual({ ok: false });
  });

  it("refuses an unverified owner email and a signed-out visitor", () => {
    expect(
      superadminAccess({
        user: { ...owner, emailVerified: false },
        session: googleSession,
        ...production,
      }).ok,
    ).toBe(false);
    expect(
      superadminAccess({ user: null, session: null, ...production }).ok,
    ).toBe(false);
  });

  describe("development bypass", () => {
    const password = { loginMethod: "email", loginEmail: null };

    it("lets the owner in after a password sign-in when Google is not configured", () => {
      expect(
        superadminAccess({
          user: owner,
          session: password,
          appEnv: "development",
          googleConfigured: false,
        }),
      ).toEqual({ ok: true, devBypass: true });
    });

    it("never applies outside development", () => {
      for (const appEnv of ["production", "test"]) {
        expect(
          superadminAccess({
            user: owner,
            session: password,
            appEnv,
            googleConfigured: false,
          }),
        ).toEqual({ ok: false });
      }
    });

    it("does not apply once Google is configured", () => {
      expect(
        superadminAccess({
          user: owner,
          session: password,
          appEnv: "development",
          googleConfigured: true,
        }),
      ).toEqual({ ok: false });
    });

    it("never lets another user in", () => {
      expect(
        superadminAccess({
          user: { email: "operator@orbit.test", emailVerified: true },
          session: password,
          appEnv: "development",
          googleConfigured: false,
        }),
      ).toEqual({ ok: false });
    });
  });
});
