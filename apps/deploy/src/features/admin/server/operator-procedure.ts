import type { OperatorPermission } from "~/features/admin/permissions";
import { TRPCError } from "@trpc/server";
import { roleCan } from "~/features/admin/permissions";
import { operatorProcedure } from "~/platform/trpc";

// NOT_FOUND, not FORBIDDEN, so the console does not reveal what exists.
export function operatorCan(permission: OperatorPermission) {
  return operatorProcedure.use(({ ctx, next }) => {
    if (!roleCan(ctx.operatorRole, permission)) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return next();
  });
}
