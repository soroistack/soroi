import { TRPCError } from "@trpc/server";
import { workspaceProcedure } from "~/platform/trpc";

// For tenant mutations. A suspended workspace can still read its data but cannot change anything.
export const activeWorkspaceProcedure = workspaceProcedure.use(
  ({ ctx, next }) => {
    if (ctx.workspace.status === "suspended") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "This workspace is suspended. Contact support to restore it.",
      });
    }
    return next();
  },
);
