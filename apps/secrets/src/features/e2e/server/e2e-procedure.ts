import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { auth } from "~/platform/auth";
import { device } from "~/platform/schema";
import { userProcedure } from "~/platform/trpc";

// Team vaults need the current workspace. A personal vault works without one.
// A phone can revoke a desktop but cannot delete its token, so a revoked device's token stops here.
export const e2eProcedure = userProcedure.use(async ({ ctx, next }) => {
  const current = await auth.session();
  const tokenId =
    current?.session.method === "token" ? current.session.id : null;
  if (tokenId) {
    const [known] = await ctx.db
      .select()
      .from(device)
      .where(eq(device.tokenId, tokenId));
    if (known?.revokedAt) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "This device was removed. Connect it again.",
      });
    }
    if (known && Date.now() - known.lastSeenAt.getTime() > 60_000) {
      await ctx.db
        .update(device)
        .set({ lastSeenAt: new Date() })
        .where(eq(device.id, known.id));
    }
  }
  const workspace = await auth.workspaces.current();
  return next({
    ctx: { workspaceId: workspace?.workspace.id ?? null, tokenId },
  });
});
