import { useSuspenseQuery } from "@tanstack/react-query";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";

// True for owners and admins. Members see everything but change only what member-access allows.
export function useCanManage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  return canManageWorkspace(data.current.role);
}
