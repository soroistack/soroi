import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { logActivity } from "~/features/activity/server/log";
import { symBox } from "~/features/e2e/e2e-input";
import { e2eProcedure } from "~/features/e2e/server/e2e-procedure";
import { vaultAccess } from "~/features/e2e/server/vault-access";
import { SHARE_HOURS } from "~/features/shares/share-options";
import { authUser, emailInWorkspace } from "~/platform/auth-tables";
import { item, share } from "~/platform/schema";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

const shareId = z.object({ shareId: z.string().regex(/^[\w-]{16,40}$/) });

async function openVault(
  ctx: {
    db: Parameters<typeof vaultAccess>[0];
    user: { id: string };
    workspaceId: string | null;
  },
  vaultId: string,
) {
  const access = await vaultAccess(
    ctx.db,
    ctx.user.id,
    ctx.workspaceId,
    vaultId,
  );
  if (!access) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Vault not found, or you have no access to it.",
    });
  }
  return access;
}

export const sharesRouter = createTRPCRouter({
  // The browser seals the item with a new key and keeps the key in the link. The server stores only the box.
  create: e2eProcedure
    .input(
      shareId.extend({
        vaultId: z.uuid(),
        itemId: z.uuid(),
        sealed: symBox,
        hours: z.union(SHARE_HOURS.map((hours) => z.literal(hours))),
        views: z.int().min(1).max(10),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const vault = await openVault(ctx, input.vaultId);
      const [found] = await ctx.db
        .select({ id: item.id })
        .from(item)
        .where(
          and(eq(item.id, input.itemId), eq(item.projectId, input.vaultId)),
        );
      if (!found) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Item not found." });
      }
      const expiresAt = new Date(Date.now() + input.hours * 3_600_000);
      await ctx.db.transaction(async (tx) => {
        await tx.insert(share).values({
          id: input.shareId,
          workspaceId: vault.project.workspaceId,
          projectId: input.vaultId,
          itemId: input.itemId,
          createdBy: ctx.user.id,
          expiresAt,
          viewsLeft: input.views,
          sealed: input.sealed,
        });
        if (vault.project.workspaceId) {
          await logActivity(tx, {
            workspaceId: vault.project.workspaceId,
            projectId: input.vaultId,
            itemId: input.itemId,
            actorId: ctx.user.id,
            action: "share.create",
            label: vault.project.name,
            ip: ctx.ip,
          });
        }
      });
      return { expiresAt };
    }),

  list: e2eProcedure
    .input(z.object({ vaultId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      await openVault(ctx, input.vaultId);
      const rows = await ctx.db
        .select({
          id: share.id,
          itemId: share.itemId,
          expiresAt: share.expiresAt,
          viewsLeft: share.viewsLeft,
          createdAt: share.createdAt,
          createdBy: emailInWorkspace(ctx.workspaceId),
        })
        .from(share)
        .leftJoin(authUser, eq(authUser.id, share.createdBy))
        .where(
          and(
            eq(share.projectId, input.vaultId),
            isNotNull(share.sealed),
            gt(share.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(share.createdAt));
      return { rows, now: new Date() };
    }),

  delete: e2eProcedure.input(shareId).mutation(async ({ ctx, input }) => {
    const [found] = await ctx.db
      .select()
      .from(share)
      .where(eq(share.id, input.shareId));
    const vault = found
      ? await vaultAccess(ctx.db, ctx.user.id, ctx.workspaceId, found.projectId)
      : undefined;
    if (!found || !vault) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Link not found." });
    }
    if (found.createdBy !== ctx.user.id && !vault.canEdit) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the creator or an editor can end this link.",
      });
    }
    await ctx.db
      .update(share)
      .set({ sealed: null, viewsLeft: 0 })
      .where(eq(share.id, found.id));
    if (found.workspaceId) {
      await logActivity(ctx.db, {
        workspaceId: found.workspaceId,
        projectId: found.projectId,
        itemId: found.itemId,
        actorId: ctx.user.id,
        action: "share.delete",
        label: vault.project.name,
        ip: ctx.ip,
      });
    }
    return { ok: true };
  }),

  // Public. Does not use a view, so link previews in chat apps do not burn the link.
  meta: publicProcedure.input(shareId).query(async ({ ctx, input }) => {
    const [found] = await ctx.db
      .select()
      .from(share)
      .where(eq(share.id, input.shareId));
    const available =
      Boolean(found?.sealed) && (found?.expiresAt ?? new Date(0)) > new Date();
    return {
      available,
      expiresAt: available ? found!.expiresAt : null,
      viewsLeft: available ? found!.viewsLeft : 0,
    };
  }),

  // Public. Uses one view and returns the box. The browser opens it with the key from the #fragment.
  open: publicProcedure.input(shareId).mutation(async ({ ctx, input }) => {
    const result = await ctx.db.transaction(async (tx) => {
      const [found] = await tx
        .select()
        .from(share)
        .where(eq(share.id, input.shareId))
        .for("update");
      if (
        !found?.sealed ||
        found.expiresAt <= new Date() ||
        found.viewsLeft < 1
      )
        return null;
      const viewsLeft = found.viewsLeft - 1;
      await tx
        .update(share)
        .set({ viewsLeft, sealed: viewsLeft === 0 ? null : found.sealed })
        .where(eq(share.id, found.id));
      if (found.workspaceId) {
        await logActivity(tx, {
          workspaceId: found.workspaceId,
          projectId: found.projectId,
          itemId: found.itemId,
          action: "share.open",
          ip: ctx.ip,
        });
      }
      return { sealed: found.sealed, viewsLeft };
    });
    if (!result) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "This link has expired or was used up.",
      });
    }
    return result;
  }),
});
