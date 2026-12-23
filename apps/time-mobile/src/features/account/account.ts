import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";

export type Account = {
  base: string;
  token: string;
  email: string;
  workspace: string;
};

/** A sign-in that ended on this phone and not yet on the server. */
export type SignOut = Pick<Account, "base" | "token">;

const KEY = "soroi-account";
const SIGN_OUTS_KEY = "soroi-sign-outs";

/** The Time server. A dev build can point at a local server with EXPO_PUBLIC_TIME_URL. */
export const TIME_URL = (
  process.env.EXPO_PUBLIC_TIME_URL ?? "https://time.soroi.dev"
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

export async function loadSignOuts(): Promise<SignOut[]> {
  return JSON.parse((await getItemAsync(SIGN_OUTS_KEY)) ?? "[]") as SignOut[];
}

export async function saveSignOuts(signOuts: SignOut[]) {
  await setItemAsync(SIGN_OUTS_KEY, JSON.stringify(signOuts));
}
