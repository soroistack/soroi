import { rememberForReauth, takeAfterReauth } from "@soroi/suite/reauth-resume";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reauthAction } from "~/features/accounts/use-resume-after-reauth";

function fakeWindow(href: string) {
  const items = new Map<string, string>();
  return {
    location: { href },
    sessionStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    },
  };
}

describe("resume after reauth", () => {
  const settings = "https://deploy.soroi.dev/settings";
  const action = reauthAction([["workspaces", "setApprovalLevel"]]);
  let win: ReturnType<typeof fakeWindow>;

  beforeEach(() => {
    win = fakeWindow(settings);
    vi.stubGlobal("window", win);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("gives the input back once on the same page", () => {
    rememberForReauth(action, { level: "all_2fa" });
    win.location.href = `${settings}#top`;
    expect(takeAfterReauth(action)).toEqual({ input: { level: "all_2fa" } });
    expect(takeAfterReauth(action)).toBeNull();
  });

  it("keeps the entry for another action, page or row", () => {
    rememberForReauth(action, { tokenId: "a" });
    expect(
      takeAfterReauth(reauthAction([["apps", "createCiToken"]])),
    ).toBeNull();
    expect(
      takeAfterReauth<{ tokenId: string }>(
        action,
        (input) => input.tokenId === "b",
      ),
    ).toBeNull();
    win.location.href = "https://deploy.soroi.dev/approvals";
    expect(takeAfterReauth(action)).toBeNull();
    win.location.href = settings;
    expect(takeAfterReauth(action)).toEqual({ input: { tokenId: "a" } });
  });

  it("tells owners of the same mutation apart", () => {
    const key = [["servers", "confirm"]];
    rememberForReauth(reauthAction(key, "r1"), { planId: "p" });
    expect(takeAfterReauth(reauthAction(key, "r2"))).toBeNull();
    expect(takeAfterReauth(reauthAction(key, "r1"))).not.toBeNull();
  });

  it("forgets the entry when the person presses Back on the Account page", () => {
    rememberForReauth(action, { level: "all" });
    const entries = vi
      .spyOn(performance, "getEntriesByType")
      .mockReturnValue([{ type: "back_forward" } as never]);
    expect(takeAfterReauth(action)).toBeNull();
    entries.mockRestore();
    expect(takeAfterReauth(action)).toBeNull();
  });

  it("forgets an entry older than 15 minutes", () => {
    vi.useFakeTimers({ now: new Date("2026-12-13T10:00:00Z") });
    rememberForReauth(action, { level: "all" });
    vi.setSystemTime(new Date("2026-12-13T10:16:00Z"));
    expect(takeAfterReauth(action)).toBeNull();
  });
});
