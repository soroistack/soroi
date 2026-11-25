import type { SignupInput, Viewer } from "~/features/accounts/accounts";
import { count } from "drizzle-orm";
import { messages, signupProblem } from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import { user } from "~/features/accounts/server/auth-schema";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export async function viewerFromHeaders(
  headers: Headers,
): Promise<Viewer | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const { id, email, name } = session.user;
  return { id, email, name };
}

export async function countUsers() {
  const [row] = await db.select({ n: count() }).from(user);
  return row?.n ?? 0;
}

// The first person can always sign up. Later people only with GLANCE_OPEN_SIGNUP.
export async function signupAllowed() {
  return env.GLANCE_OPEN_SIGNUP || (await countUsers()) === 0;
}

export async function signUpWithEmail(input: SignupInput, headers: Headers) {
  const problem = signupProblem(input);
  if (problem) return { ok: false as const, message: problem };
  if (!(await signupAllowed())) {
    return { ok: false as const, message: messages.signupClosed };
  }
  try {
    await auth.api.signUpEmail({
      body: {
        email: input.email,
        password: input.password,
        name: input.email.split("@")[0] ?? input.email,
      },
      headers,
    });
  } catch {
    return { ok: false as const, message: messages.emailTaken };
  }
  return { ok: true as const };
}

export async function logInWithEmail(
  email: string,
  password: string,
  headers: Headers,
) {
  try {
    await auth.api.signInEmail({ body: { email, password }, headers });
    return true;
  } catch {
    return false;
  }
}

export async function logOutSession(headers: Headers) {
  await auth.api.signOut({ headers });
}
