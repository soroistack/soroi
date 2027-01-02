import type { Account } from "~/features/account/account";
import { beforeEach, expect, it, vi } from "vitest";
import {
  currentAccount,
  signIn,
  signOut,
  startSession,
} from "~/features/account/session";
import { loadLatest } from "~/features/chat/actions";
import { changeChat, chat } from "~/features/chat/store";
import { syncNow } from "~/features/sync/engine";

// The phone around the app: its key store, disk, notices and the server.
const native = vi.hoisted(() => ({
  unregister: vi.fn(async () => {}),
  dismissAll: vi.fn(async () => {}),
  clearImages: vi.fn(async () => true),
}));
vi.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
  Platform: { OS: "ios" },
}));
vi.mock("expo/fetch", () => ({ fetch: vi.fn() }));
vi.mock("expo-constants", () => ({ default: {} }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "id" }));
vi.mock("expo-device", () => ({ isDevice: true }));
vi.mock("expo-sharing", () => ({ shareAsync: vi.fn() }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));
vi.mock("expo-image", () => ({
  Image: {
    clearDiskCache: native.clearImages,
    clearMemoryCache: async () => true,
  },
}));
vi.mock("expo-file-system", () => {
  class Entry {
    exists = false;
    create() {}
    delete() {}
    writeSync() {}
  }
  return { Directory: Entry, File: Entry, Paths: {} };
});
vi.mock("expo-notifications", () => ({
  AndroidImportance: {},
  setNotificationHandler: () => {},
  unregisterForNotificationsAsync: native.unregister,
  dismissAllNotificationsAsync: native.dismissAll,
}));

const account = (name: string): Account => ({
  base: "https://chat.test",
  token: `ch_${name}`,
  userId: name,
  email: `${name}@soroi.test`,
  workspace: "Studio",
});
const waiting = {
  id: "m1",
  channelId: "c1",
  parentId: null,
  body: "Not sent yet",
  createdAt: "2026-12-22T10:00:00.000Z",
  files: [],
  error: null,
};

const fail = (status: number, code: string) =>
  Response.json(
    { error: { json: { message: code, data: { code } } } },
    { status },
  );
let answer: (url: string, init: RequestInit) => Response | Promise<Response>;
const requests: { path: string; token: string | null }[] = [];

beforeEach(async () => {
  requests.length = 0;
  answer = () => Response.json({ result: { data: { json: null } } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const token = new Headers(init.headers).get("authorization");
    requests.push({ path: new URL(url).pathname, token });
    return answer(url, init);
  });
  await startSession();
  await signIn(account("mari"));
  requests.length = 0;
  vi.clearAllMocks();
});

it("keeps the account and the unsent messages when the server has a fault or lacks a call", async () => {
  changeChat({ outbox: [waiting] });
  for (const [status, code] of [
    [500, "INTERNAL_SERVER_ERROR"],
    [404, "NOT_FOUND"],
  ] as const) {
    answer = () => fail(status, code);
    await syncNow();
    expect(currentAccount()?.userId).toBe("mari");
    expect(chat().outbox).toEqual([waiting]);
  }
});

it("signs out when the person is no longer in the workspace", async () => {
  answer = () => fail(403, "FORBIDDEN");
  await syncNow();
  expect(currentAccount()).toBeNull();
});

it("signs out once when the server refuses the token", async () => {
  answer = () => fail(401, "UNAUTHORIZED");
  await syncNow();
  await vi.waitFor(() => expect(currentAccount()).toBeNull());
  expect(native.unregister).toHaveBeenCalledTimes(1);
});

it("stops the notices and ends the sign-in on sign-out, also when this start did not register the phone", async () => {
  await signOut();
  expect(requests).toEqual([
    { path: "/api/trpc/push.unregister", token: "Bearer ch_mari" },
    { path: "/api/mobile/sign-out", token: "Bearer ch_mari" },
  ]);
  expect(native.unregister).toHaveBeenCalled();
  expect(native.dismissAll).toHaveBeenCalled();
});

it("ends the old account's sign-in when another one signs in", async () => {
  await signIn(account("jaan"));
  expect(requests).toEqual([
    { path: "/api/trpc/push.unregister", token: "Bearer ch_mari" },
    { path: "/api/mobile/sign-out", token: "Bearer ch_mari" },
  ]);
  expect(currentAccount()?.userId).toBe("jaan");
});

it("deletes the pictures it kept on sign-out", async () => {
  await signOut();
  expect(native.clearImages).toHaveBeenCalled();
});

it("drops an answer that comes after another person signed in", async () => {
  let finish = (_response: Response) => {};
  answer = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const late = loadLatest("c1").catch(() => {});
  answer = () => Response.json({ result: { data: { json: null } } });
  await signIn(account("jaan"));
  finish(
    Response.json({
      result: {
        data: {
          json: {
            messages: [{ id: "m9", seq: 9, channelId: "c1", body: "Private" }],
            olderCursor: null,
          },
        },
      },
    }),
  );
  await late;
  expect(chat().rooms).toEqual({});
});
