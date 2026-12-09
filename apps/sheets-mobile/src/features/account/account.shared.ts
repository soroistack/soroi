export type Account = {
  base: string;
  token: string;
  email: string;
  workspace: string;
};

/** The Sheets server. A dev build can point at a local server with EXPO_PUBLIC_SHEETS_URL. */
export const SHEETS_URL = (
  process.env.EXPO_PUBLIC_SHEETS_URL ?? "https://sheets.soroi.dev"
).replace(/\/+$/, "");
