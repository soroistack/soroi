import {
  isUnlockTicket,
  lockProof,
  signUnlockTicket,
} from "@soroi/suite/browser-lock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "test-relay-secret-test-relay-secret-1234";

vi.mock("~/platform/env", () => ({
  env: {
    BASE_URL: "https://deploy.soroi.test",
    DEPLOY_RELAY_SECRET: "test-relay-secret-test-relay-secret-1234",
  },
}));

const load = () => import("~/features/accounts/server/browser-lock");
const withCookies = (cookies: Record<string, string>) =>
  new Headers({
    cookie: Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; "),
  });

const SESSION = "__Secure-soroi_session";
const BROWSER = "__Host-deploy_browser";

describe("browser lock", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-21T10:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  it("refuses the shared session cookie without this browser's own cookie", async () => {
    const { isUnlockedBrowser } = await load();
    const proof = lockProof(SECRET, "deploy-browser", "session-1");
    expect(isUnlockedBrowser(withCookies({ [SESSION]: "session-1" }))).toBe(
      false,
    );
    expect(
      isUnlockedBrowser(
        withCookies({ [SESSION]: "session-2", [BROWSER]: proof }),
      ),
    ).toBe(false);
    expect(
      isUnlockedBrowser(
        withCookies({
          [SESSION]: "session-1",
          [BROWSER]: lockProof(SECRET, "account-browser", "session-1"),
        }),
      ),
    ).toBe(false);
    expect(
      isUnlockedBrowser(
        withCookies({ [SESSION]: "session-1", [BROWSER]: proof }),
      ),
    ).toBe(true);
  });

  it("takes a ticket only in the browser that asked, for its session, for a minute", async () => {
    const { pathOfTicket, unlockStateCookie } = await load();
    const state = "state-1";
    const [pair = ""] = unlockStateCookie(state, "/servers?v=1.5").split(";");
    const headers = new Headers({ cookie: `${SESSION}=session-1; ${pair}` });
    const ticket = signUnlockTicket(SECRET, {
      app: "deploy",
      state,
      sessionToken: "session-1",
    });
    expect(pathOfTicket(headers, ticket)).toBe("/servers?v=1.5");
    expect(
      pathOfTicket(withCookies({ [SESSION]: "session-1" }), ticket),
    ).toBeNull();
    expect(
      isUnlockTicket(SECRET, ticket, {
        app: "deploy",
        state,
        sessionToken: "session-2",
      }),
    ).toBe(false);
    expect(
      isUnlockTicket(SECRET, ticket, {
        app: "mail",
        state,
        sessionToken: "session-1",
      }),
    ).toBe(false);
    vi.setSystemTime(new Date("2026-12-21T10:01:01Z"));
    expect(pathOfTicket(headers, ticket)).toBeNull();
  });
});
