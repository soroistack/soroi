import type { SignupInput, Theme, Viewer } from "~/features/accounts/accounts";
import { and, count, eq, or, sql } from "drizzle-orm";
import {
  messages,
  PASSWORD_MIN_LENGTH,
  validUsername,
} from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import { account, user } from "~/features/accounts/server/auth-schema";
import {
  soroiSession,
  soroiWorkspaceSlug,
  syncSoroiUser,
} from "~/features/accounts/server/soroi";
import { namespaces } from "~/features/repos/server/schema";
import { db } from "~/platform/db";
import { env, suiteMode } from "~/platform/env";

type Result<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; message: string };

const viewerColumns = {
  id: user.id,
  username: user.username,
  email: user.email,
  isAdmin: user.isAdmin,
  theme: user.theme,
};

function toViewer(row: {
  id: string;
  username: string | null;
  email: string;
  isAdmin: boolean;
  theme: string;
}): Viewer {
  return { ...row, username: row.username ?? "", theme: row.theme as Theme };
}

export async function countUsers() {
  const [row] = await db.select({ n: count() }).from(user);
  return row?.n ?? 0;
}

// The first person can always sign up. Later people only with --open-signup.
export async function signupAllowed() {
  if (suiteMode) return false;
  return env.PLAINGIT_OPEN_SIGNUP || (await countUsers()) === 0;
}

// Makes the account and its namespace. The first account becomes the instance admin (see auth.ts).
export async function createUser(input: SignupInput): Promise<Result<Viewer>> {
  if (suiteMode)
    return { ok: false, status: 403, message: messages.suiteAccounts };
  const { username, email, password } = input;
  if (!validUsername(username))
    return { ok: false, status: 400, message: messages.badUsername };
  if (!email.includes("@"))
    return { ok: false, status: 400, message: messages.badEmail };
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, status: 400, message: messages.shortPassword };
  }
  const [slugTaken] = await db
    .select({ id: namespaces.id })
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, username))
    .limit(1);
  if (slugTaken)
    return { ok: false, status: 409, message: messages.usernameTaken };
  const [emailTaken] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(sql`lower(${user.email})`, email.toLowerCase()))
    .limit(1);
  if (emailTaken)
    return { ok: false, status: 409, message: messages.emailTaken };

  try {
    await auth.api.signUpEmail({
      body: { email, password, name: username, username },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/username/i.test(message))
      return { ok: false, status: 409, message: messages.usernameTaken };
    if (/email|exists/i.test(message))
      return { ok: false, status: 409, message: messages.emailTaken };
    throw new Error("Could not create the account.", { cause: error });
  }
  const created = await userByUsername(username);
  if (!created) throw new Error("The new account is missing.");
  return { ok: true, value: created };
}

export async function userByUsername(username: string) {
  const [row] = await db
    .select(viewerColumns)
    .from(user)
    .where(eq(user.username, username.trim().toLowerCase()))
    .limit(1);
  return row ? toViewer(row) : null;
}

export async function userById(id: string) {
  const [row] = await db
    .select(viewerColumns)
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  return row ? toViewer(row) : null;
}

// Finds the account of a username or an email, for the login form.
export async function emailForLogin(login: string) {
  const value = login.trim().toLowerCase();
  const [row] = await db
    .select({ email: user.email })
    .from(user)
    .where(or(eq(user.username, value), eq(sql`lower(${user.email})`, value)))
    .limit(1);
  return row?.email ?? null;
}

// A hash of a random password. Checking it costs the same as a real check, so the answer time does not
// tell whether a username exists.
let dummyHash: Promise<string> | undefined;

// Checks a username or email and its password, for git over HTTPS. The same answer for an unknown user and a
// wrong password.
export async function checkPassword(login: string, password: string) {
  const value = login.trim().toLowerCase();
  const [row] = await db
    .select({ ...viewerColumns, hash: account.password })
    .from(user)
    .innerJoin(
      account,
      and(eq(account.userId, user.id), eq(account.providerId, "credential")),
    )
    .where(or(eq(user.username, value), eq(sql`lower(${user.email})`, value)))
    .limit(1);
  if (!row?.hash) {
    dummyHash ??= Bun.password.hash(crypto.randomUUID(), {
      algorithm: "argon2id",
    });
    await Bun.password.verify(password, await dummyHash);
    return null;
  }
  const { hash, ...rest } = row;
  return (await Bun.password.verify(password, hash)) ? toViewer(rest) : null;
}

export async function viewerFromHeaders(headers: Headers) {
  return (await sessionFromHeaders(headers)).viewer;
}

const signedOut = { viewer: null, activeWorkspace: null, recentSignIn: false };

// The viewer and, in suite mode, the Git slug of the workspace that is active in Soroi Account.
export async function sessionFromHeaders(headers: Headers) {
  if (suiteMode) {
    const session = await soroiSession(headers);
    if (!session) return signedOut;
    await syncSoroiUser(session.userId, 30_000);
    const activeWorkspace = session.workspaceId
      ? await soroiWorkspaceSlug(session.userId, session.workspaceId)
      : null;
    return {
      viewer: await userById(session.userId),
      activeWorkspace,
      recentSignIn: session.recentSignIn,
    };
  }
  const session = await auth.api.getSession({ headers });
  if (!session) return signedOut;
  return {
    viewer: await userById(session.user.id),
    activeWorkspace: null,
    recentSignIn: true,
  };
}

// The owner of an access token or SSH key. Suite mode first copies their workspaces from Soroi
// again, and refuses a person whose Soroi account is gone.
export async function credentialUser(userId: string) {
  if (suiteMode && !(await syncSoroiUser(userId, 0))) return null;
  return userById(userId);
}

export async function setTheme(userId: string, theme: Theme) {
  await db.update(user).set({ theme }).where(eq(user.id, userId));
}

export async function namespaceOfUser(userId: string) {
  const [row] = await db
    .select({ id: namespaces.id, slug: namespaces.slug })
    .from(namespaces)
    .where(eq(namespaces.userId, userId))
    .limit(1);
  return row ?? null;
}
