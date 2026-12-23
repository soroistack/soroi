import type { Account, SignOut } from "~/features/account/account.shared";

export type { Account, SignOut } from "~/features/account/account.shared";
export { SHEETS_URL } from "~/features/account/account.shared";

// Expo web has no SecureStore. The browser build is for testing only, so the account sits in localStorage.
const KEY = "soroi-account";
const SIGN_OUTS_KEY = "soroi-sign-outs";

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

export async function loadSignOuts(): Promise<SignOut[]> {
  return JSON.parse(localStorage.getItem(SIGN_OUTS_KEY) ?? "[]") as SignOut[];
}

export async function saveSignOuts(signOuts: SignOut[]) {
  localStorage.setItem(SIGN_OUTS_KEY, JSON.stringify(signOuts));
}
