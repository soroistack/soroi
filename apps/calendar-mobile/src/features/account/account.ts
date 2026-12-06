import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";

export type Account = {
  base: string;
  token: string;
  workspace: string;
  email: string;
};

const KEY = "soroi-account";

/** The Calendar server. A dev build can point at a local server with EXPO_PUBLIC_CALENDAR_URL. */
export const CALENDAR_URL = (
  process.env.EXPO_PUBLIC_CALENDAR_URL ?? "https://calendar.soroi.dev"
).replace(/\/+$/, "");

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
  await setItemAsync(KEY, JSON.stringify(account));
}

export async function forgetAccount() {
  await deleteItemAsync(KEY);
}
