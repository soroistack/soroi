import { auth } from "~/platform/auth";
import { userProcedure } from "~/platform/trpc";

// Team vaults need the current workspace. A personal vault works without one.
export const e2eProcedure = userProcedure.use(async ({ next }) => {
  const workspace = await auth.workspaces.current();
  return next({ ctx: { workspaceId: workspace?.workspace.id ?? null } });
});
