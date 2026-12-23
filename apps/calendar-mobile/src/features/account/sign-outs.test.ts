import type { SignOut } from "~/features/account/account";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

let stored: SignOut[] = [];
vi.mock("~/features/account/account", () => ({
  loadSignOuts: async () => stored,
  saveSignOuts: async (next: SignOut[]) => {
    stored = next;
  },
}));

const phone = { base: "https://calendar.example", token: "sc_phone" };
const fetchMock = vi.fn<typeof fetch>();

// A new module is the app after a restart: only the stored tokens are left.
const startApp = () => import("~/features/account/sign-outs");

beforeEach(() => {
  stored = [];
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock.mockReset());
});
afterEach(() => vi.useRealTimers());

test("a sign-out without a connection reaches the server after a restart", async () => {
  fetchMock.mockRejectedValue(new TypeError("Network request failed"));
  await (await startApp()).endSignIn(phone);
  await vi.advanceTimersByTimeAsync(0);
  expect(stored).toEqual([phone]);

  vi.clearAllTimers();
  vi.resetModules();
  // A Wi-Fi login page answers 200. Only the server's 204 ends the sign-in.
  fetchMock.mockResolvedValue(new Response("Log in to the Wi-Fi"));
  await (await startApp()).resumeSignOuts();
  await vi.advanceTimersByTimeAsync(0);
  expect(stored).toEqual([phone]);

  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  await vi.advanceTimersByTimeAsync(30_000);
  expect(stored).toEqual([]);
  expect(fetchMock).toHaveBeenLastCalledWith(
    "https://calendar.example/auth/revoke",
    expect.objectContaining({
      method: "POST",
      headers: { Authorization: "Bearer sc_phone" },
    }),
  );

  fetchMock.mockClear();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetchMock).not.toHaveBeenCalled();
});
