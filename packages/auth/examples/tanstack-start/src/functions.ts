import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/auth";

type Credentials = { email: string; password: string; next?: string };

export const currentUser = createServerFn().handler(() => auth.user());

export const requiredUser = createServerFn().handler(() => auth.requireUser());

export const signIn = createServerFn({ method: "POST" })
  .validator((data: Credentials) => data)
  .handler(({ data }) => auth.password.signIn(data));

export const signUp = createServerFn({ method: "POST" })
  .validator((data: Credentials & { name?: string }) => data)
  .handler(({ data }) => auth.password.signUp(data));

export const requestReset = createServerFn({ method: "POST" })
  .validator((data: { email: string }) => data)
  .handler(({ data }) => auth.password.requestReset(data));

export const resetPassword = createServerFn({ method: "POST" })
  .validator((data: { token: string; password: string }) => data)
  .handler(({ data }) => auth.password.reset(data));

export const verifyTwoFactor = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => data)
  .handler(({ data }) => auth.twoFactor.verify(data));

export const settingsData = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const current = await auth.workspaces.current();
  return {
    user,
    sessions: await auth.sessions.list(),
    twoFactor: await auth.twoFactor.status(),
    tokens: await auth.tokens.list(),
    workspaces: await auth.workspaces.list(),
    current,
    members: current ? await auth.workspaces.members() : [],
    invites: current && current.role !== "member" ? await auth.workspaces.invites() : [],
  };
});

export const changePassword = createServerFn({ method: "POST" })
  .validator((data: { current?: string; next: string }) => data)
  .handler(({ data }) => auth.account.changePassword(data));

export const revokeSession = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(({ data }) => auth.sessions.revoke(data));

export const revokeOtherSessions = createServerFn({ method: "POST" }).handler(() => auth.sessions.revokeOthers());

export const setupTwoFactor = createServerFn({ method: "POST" }).handler(() => auth.twoFactor.setup());

export const enableTwoFactor = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => data)
  .handler(({ data }) => auth.twoFactor.enable(data));

export const createToken = createServerFn({ method: "POST" })
  .validator((data: { name: string }) => data)
  .handler(({ data }) => auth.tokens.create(data));

export const revokeToken = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(({ data }) => auth.tokens.revoke(data));

export const createWorkspace = createServerFn({ method: "POST" })
  .validator((data: { name: string }) => data)
  .handler(({ data }) => auth.workspaces.create(data));

export const inviteMember = createServerFn({ method: "POST" })
  .validator((data: { email: string; role: "owner" | "admin" | "member" }) => data)
  .handler(({ data }) => auth.workspaces.invite(data));

export const inviteInfo = createServerFn()
  .validator((data: { token: string }) => data)
  .handler(({ data }) => auth.workspaces.inviteInfo(data));

export const acceptInvite = createServerFn({ method: "POST" })
  .validator((data: { token: string }) => data)
  .handler(({ data }) => auth.workspaces.acceptInvite(data));
