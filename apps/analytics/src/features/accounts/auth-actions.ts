import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/features/accounts/server/auth";

// Clears the shared cookie, so this signs the user out of every Soroi app.
export const logOut = createServerFn({ method: "POST" }).handler(async () => {
  await auth.signOut();
  return { ok: true };
});
