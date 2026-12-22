export type Account = {
  base: string;
  token: string;
  userId: string;
  email: string;
  workspace: string;
};

/** The Chat server. A dev build can point at a local server with EXPO_PUBLIC_CHAT_URL. */
export const CHAT_URL = (
  process.env.EXPO_PUBLIC_CHAT_URL ?? "https://chat.soroi.dev"
).replace(/\/+$/, "");
