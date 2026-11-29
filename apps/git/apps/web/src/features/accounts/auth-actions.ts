import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
  loginInput,
  messages,
  safeNextPath,
  signupInput,
} from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import {
  createUser,
  emailForLogin,
  signupAllowed,
} from "~/features/accounts/server/service";
import { soroi } from "~/features/accounts/server/soroi";
import { suiteMode } from "~/platform/env";

// The login, sign-up and logout forms. better-auth sets and clears the session cookie
// (through its TanStack Start plugin).

type Outcome = { ok: true; next: string } | { ok: false; message: string };

// Accepts a username or an email. Unknown users and wrong passwords get the same message.
export const logIn = createServerFn({ method: "POST" })
  .validator(loginInput)
  .handler(async ({ data }): Promise<Outcome> => {
    const email = await emailForLogin(data.login);
    if (!email) return { ok: false, message: messages.wrongLogin };
    try {
      await auth.api.signInEmail({
        body: { email, password: data.password },
        headers: getRequestHeaders(),
      });
    } catch {
      return { ok: false, message: messages.wrongLogin };
    }
    return { ok: true, next: safeNextPath(data.next) };
  });

export const signUp = createServerFn({ method: "POST" })
  .validator(signupInput)
  .handler(async ({ data }): Promise<Outcome> => {
    if (!(await signupAllowed()))
      return { ok: false, message: messages.signupClosed };
    const res = await createUser(data);
    if (!res.ok) return { ok: false, message: res.message };
    await auth.api.signInEmail({
      body: { email: data.email, password: data.password },
      headers: getRequestHeaders(),
    });
    return { ok: true, next: "/settings/keys" };
  });

// Suite mode ends the shared Soroi session, so every suite app logs out.
export const logOut = createServerFn({ method: "POST" }).handler(async () => {
  if (suiteMode) {
    await soroi().auth.signOut();
    return { ok: true };
  }
  await auth.api.signOut({ headers: getRequestHeaders() });
  return { ok: true };
});
