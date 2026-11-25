import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
  loginInput,
  messages,
  safeNextPath,
  signupInput,
} from "~/features/accounts/accounts";
import {
  logInWithEmail,
  logOutSession,
  signUpWithEmail,
} from "~/features/accounts/server/service";

// better-auth sets and clears the session cookie through its TanStack Start plugin.

type Outcome = { ok: true; next: string } | { ok: false; message: string };

export const logIn = createServerFn({ method: "POST" })
  .validator(loginInput)
  .handler(async ({ data }): Promise<Outcome> => {
    const ok = await logInWithEmail(
      data.email,
      data.password,
      getRequestHeaders(),
    );
    if (!ok) return { ok: false, message: messages.wrongLogin };
    return { ok: true, next: safeNextPath(data.next) };
  });

export const signUp = createServerFn({ method: "POST" })
  .validator(signupInput)
  .handler(async ({ data }): Promise<Outcome> => {
    const res = await signUpWithEmail(data, getRequestHeaders());
    if (!res.ok) return res;
    return { ok: true, next: "/sites/new" };
  });

export const logOut = createServerFn({ method: "POST" }).handler(async () => {
  await logOutSession(getRequestHeaders());
  return { ok: true };
});
