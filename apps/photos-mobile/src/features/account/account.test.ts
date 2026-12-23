import { expect, it, vi } from "vitest";

// A keychain as iOS has it: an item saved for "when unlocked" cannot be read on a locked phone.
const keychain = vi.hoisted(() => ({
  items: new Map<string, { value: string; whenLocked: boolean }>(),
  locked: false,
}));

vi.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: "after-first-unlock",
  setItemAsync: async (
    key: string,
    value: string,
    options?: { keychainAccessible?: string },
  ) => {
    const whenLocked = options?.keychainAccessible === "after-first-unlock";
    keychain.items.set(key, { value, whenLocked });
  },
  getItemAsync: async (key: string) => {
    const item = keychain.items.get(key);
    if (item && keychain.locked && !item.whenLocked)
      throw new Error("User interaction is not allowed.");
    return item?.value ?? null;
  },
  deleteItemAsync: async (key: string) => keychain.items.delete(key),
}));

// The ending loads the phone's file, not the one for the browser.
const { loadAccount, saveAccount } =
  await import("~/features/account/account.js");

it("reads the account on a locked phone, where iOS runs the background backup", async () => {
  const account = {
    base: "https://photos.soroi.dev",
    token: "ph_test",
    email: "mari@soroi.test",
    workspace: "Kodu",
  };
  await saveAccount(account);
  keychain.locked = true;
  expect(await loadAccount()).toEqual(account);
});
