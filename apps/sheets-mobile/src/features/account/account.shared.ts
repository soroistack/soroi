export type Account = {
  base: string;
  token: string;
  email: string;
  workspace: string;
};

/** A sign-in that ended on this phone and not yet on the server. */
export type SignOut = Pick<Account, "base" | "token">;

/** The Sheets server. A dev build can point at a local server with EXPO_PUBLIC_SHEETS_URL. */
export const SHEETS_URL = (
  process.env.EXPO_PUBLIC_SHEETS_URL ?? "https://sheets.soroi.dev"
).replace(/\/+$/, "");
