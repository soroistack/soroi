import type { Account } from "~/features/account/account.shared";
import {
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  deleteItemAsync,
  getItemAsync,
  setItemAsync,
} from "expo-secure-store";

export type { Account } from "~/features/account/account.shared";
export { PHOTOS_URL } from "~/features/account/account.shared";

const KEY = "soroi-account";

export async function loadAccount(): Promise<Account | null> {
  const raw = await getItemAsync(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Account;
  } catch {
    return null;
  }
}

export async function saveAccount(account: Account) {
  // iOS runs the background backup mostly while the phone is locked, and it needs the token then.
  await setItemAsync(KEY, JSON.stringify(account), {
    keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function forgetAccount() {
  await deleteItemAsync(KEY);
}
