// Server functions for the home page.
import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/platform/auth";

export const getHome = createServerFn().handler(async () => {
  const [twoFactor, members, sessions] = await Promise.all([
    auth.twoFactor.status(),
    auth.workspaces.members(),
    auth.sessions.list(),
  ]);
  return {
    twoFactorEnabled: twoFactor.enabled,
    memberCount: members.length,
    sessionCount: sessions.length,
  };
});
