// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { auth, googleEnabled } from "~/platform/auth";

type Credentials = { email: string; password: string; next?: string };

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  return {
    user: { id: user.id, email: user.email, name: user.name },
    workspace: current?.workspace ?? null,
    role: current?.role ?? null,
    workspaces: workspaces.map((row) => ({ ...row.workspace, role: row.role })),
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

// The login and sign-up pages show "Continue with Google" only when the server has its keys.
export const getSignInOptions = createServerFn().handler(() => ({
  google: googleEnabled,
}));

export const signIn = createServerFn({ method: "POST" })
  .validator((data: Credentials) => data)
  .handler(({ data }) => auth.password.signIn(data));

// The second sign-in step. The challenge cookie from signIn says who signs in and where to go next.
export const verifyTwoFactor = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => data)
  .handler(({ data }) => auth.twoFactor.verify({ code: data.code }));

export const signUp = createServerFn({ method: "POST" })
  .validator((data: Credentials & { name?: string }) => data)
  .handler(({ data }) => auth.password.signUp(data));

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

export const acceptInvite = createServerFn({ method: "POST" })
  .validator((data: { token: string }) => data)
  .handler(({ data }) => auth.workspaces.acceptInvite(data));
