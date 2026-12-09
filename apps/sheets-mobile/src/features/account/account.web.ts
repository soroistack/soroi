import type { Account } from "~/features/account/account.shared";

export type { Account } from "~/features/account/account.shared";
export { SHEETS_URL } from "~/features/account/account.shared";

// Expo web has no SecureStore. The browser build is for testing only, so the account sits in localStorage.
const KEY = "soroi-account";

export async function loadAccount(): Promise<Account | null> {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Account;
  } catch {
    return null;
  }
}

export async function saveAccount(account: Account) {
  localStorage.setItem(KEY, JSON.stringify(account));
}

export async function forgetAccount() {
  localStorage.removeItem(KEY);
}
