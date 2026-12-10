import type { SecureStoreOptions } from "expo-secure-store";
import {
  AFTER_FIRST_UNLOCK,
  deleteItemAsync,
  getItemAsync,
  setItemAsync,
} from "expo-secure-store";

export type Account = {
  base: string;
  token: string;
  email: string;
};

const KEY = "soroi-account";
// Background tasks run while the phone is locked, so they must read the token then too.
const STORE: SecureStoreOptions = { keychainAccessible: AFTER_FIRST_UNLOCK };

/** The Map server, which holds Find. A dev build can point at a local server with EXPO_PUBLIC_MAP_URL. */
export const MAP_URL = (
  process.env.EXPO_PUBLIC_MAP_URL ?? "https://map.soroi.dev"
).replace(/\/+$/, "");

export async function loadAccount(): Promise<Account | null> {
  const raw = await getItemAsync(KEY, STORE);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Account;
  } catch {
    return null;
  }
}

export async function saveAccount(account: Account) {
  await setItemAsync(KEY, JSON.stringify(account), STORE);
}

export async function forgetAccount() {
  await deleteItemAsync(KEY, STORE);
}
