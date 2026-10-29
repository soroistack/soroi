import type { OperatorPermission } from "~/features/admin/permissions";
import { useRouteContext } from "@tanstack/react-router";

// UI only. The server checks every permission again in operatorCan.
export function useCan(permission: OperatorPermission) {
  return useRouteContext({
    from: "/_app/admin",
    select: (context) => context.operatorAccess.can[permission],
  });
}
