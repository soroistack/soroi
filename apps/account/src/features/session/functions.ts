// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { readPinnedApps } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { memberColor } from "~/features/workspace/server/member-colors";
import { auth, emailEnabled, googleEnabled } from "~/platform/auth";
import { pool } from "~/platform/db";

type Credentials = { email: string; password: string; next?: string };

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const [current, workspaces, pinnedApps] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
    readPinnedApps(pool, user.id),
  ]);
  const color = current
    ? await memberColor(current.workspace.id, user.id)
    : null;
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      color,
      pinnedApps,
    },
    workspace: current?.workspace ?? null,
    role: current?.role ?? null,
    workspaces: workspaces.map((row) => ({ ...row.workspace, role: row.role })),
    emailEnabled,
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

// What the login and sign-up pages offer: Google needs its keys, sign-up and password reset need e-mail.
export const getSignInOptions = createServerFn().handler(() => ({
  google: googleEnabled,
  email: emailEnabled,
}));

export const signIn = createServerFn({ method: "POST" })
  .validator((data: Credentials) => data)
  .handler(({ data }) => auth.password.signIn(data));

// The second sign-in step. The challenge cookie from signIn says who signs in and where to go next.
export const verifyTwoFactor = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => data)
  .handler(({ data }) => auth.twoFactor.verify({ code: data.code }));

export const startEnrolment = createServerFn({ method: "POST" }).handler(() =>
  auth.twoFactor.startEnrolment(),
);

export const finishEnrolment = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => data)
  .handler(({ data }) => auth.twoFactor.finishEnrolment({ code: data.code }));

export const signUp = createServerFn({ method: "POST" })
  .validator((data: Credentials & { name?: string }) => data)
  .handler(({ data }) => auth.password.signUp(data));

export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((data: { email: string }) => data)
  .handler(({ data }) => auth.password.requestReset(data));

export const resetPassword = createServerFn({ method: "POST" })
  .validator((data: { token: string; password: string }) => data)
  .handler(({ data }) => auth.password.reset(data));

// How the signed-in person can prove it is them. Null means signed out.
export const getReauthOptions = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const { enabled } = await auth.twoFactor.status();
  return {
    method: enabled
      ? ("code" as const)
      : user.hasPassword
        ? ("password" as const)
        : ("sign_in" as const),
    google: googleEnabled,
  };
});

export const reauthenticate = createServerFn({ method: "POST" })
  .validator((data: { password?: string; code?: string }) => data)
  .handler(({ data }) => auth.account.reauthenticate(data));

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const createWorkspace = createServerFn({ method: "POST" })
  .validator((data: { name: string }) => data)
  .handler(({ data }) => auth.workspaces.create({ name: data.name.trim() }));

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator((data: { workspaceId: string }) => data)
  .handler(({ data }) => auth.workspaces.switch(data));

export const inviteInfo = createServerFn()
  .validator((data: { token: string }) => data)
  .handler(({ data }) => auth.workspaces.inviteInfo(data));

// The signed-in person's e-mails for the invite page. Null means signed out.
export const getInvitee = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const { main, extra, pending } = await auth.account.emails();
  return { hasPassword: user.hasPassword, main, extra, pending };
});

export const acceptInvite = createServerFn({ method: "POST" })
  .validator((data: { token: string }) => data)
  .handler(({ data }) => auth.workspaces.acceptInvite(data));
