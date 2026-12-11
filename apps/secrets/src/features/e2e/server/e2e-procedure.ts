import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { auth } from "~/platform/auth";
import { device } from "~/platform/schema";
import { userProcedure } from "~/platform/trpc";

// A phone can revoke a desktop but cannot delete its token, so a revoked device's token stops here.
// Returns the token id for a device call, null for a browser session.
export async function checkDevice(db: DbOrTx) {
  const current = await auth.session();
  const tokenId =
    current?.session.method === "token" ? current.session.id : null;
  if (!tokenId) return { ok: true as const, tokenId };
  const [known] = await db
    .select()
    .from(device)
    .where(eq(device.tokenId, tokenId));
  if (known?.revokedAt) return { ok: false as const, tokenId };
  if (known && Date.now() - known.lastSeenAt.getTime() > 60_000) {
    await db
      .update(device)
      .set({ lastSeenAt: new Date() })
      .where(eq(device.id, known.id));
  }
  return { ok: true as const, tokenId };
}

export const DEVICE_REMOVED = "This device was removed. Connect it again.";

// Team vaults need the current workspace. A personal vault works without one.
export const e2eProcedure = userProcedure.use(async ({ ctx, next }) => {
  const checked = await checkDevice(ctx.db);
  if (!checked.ok) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: DEVICE_REMOVED });
  }
  const workspace = await auth.workspaces.current();
  return next({
    ctx: {
      workspaceId: workspace?.workspace.id ?? null,
      tokenId: checked.tokenId,
    },
  });
});
