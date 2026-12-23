import type { Account, SignOut } from "~/features/account/account.shared";
import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";

export type { Account, SignOut } from "~/features/account/account.shared";
export { SHEETS_URL } from "~/features/account/account.shared";

const KEY = "soroi-account";
const SIGN_OUTS_KEY = "soroi-sign-outs";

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

export async function loadSignOuts(): Promise<SignOut[]> {
  return JSON.parse((await getItemAsync(SIGN_OUTS_KEY)) ?? "[]") as SignOut[];
}

export async function saveSignOuts(signOuts: SignOut[]) {
  await setItemAsync(SIGN_OUTS_KEY, JSON.stringify(signOuts));
}
