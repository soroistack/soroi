import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { logActivity } from "~/features/activity/server/log";
import { findSecret } from "~/features/secrets/server/find-secret";
import { openFields } from "~/features/secrets/server/sealing";
import { SHARE_HOURS } from "~/features/shares/share-options";
import { newKey, seal } from "~/features/vault/server/crypto";
import { authUser } from "~/platform/auth-tables";
import { share } from "~/platform/schema";
import {
  createTRPCRouter,
  projectProcedure,
  publicProcedure,
} from "~/platform/trpc";

const shareId = z.object({ shareId: z.string().min(10).max(40) });

export const sharesRouter = createTRPCRouter({
  // The server seals a copy with a new random key, returns the key once, and forgets it.
  create: projectProcedure
    .input(
      z.object({
        secretId: z.uuid(),
        hours: z.union(SHARE_HOURS.map((hours) => z.literal(hours))),
        views: z.int().min(1).max(10),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const found = await findSecret(ctx.db, ctx.project.id, input.secretId);
      const fields = openFields(ctx.project, found.id, found.sealed);
      const id = randomBytes(12).toString("base64url");
      const key = newKey();
      const payload = JSON.stringify({
        kind: found.kind,
        name: found.name,
        url: found.url,
        username: found.username,
        fields,
      });
      const expiresAt = new Date(Date.now() + input.hours * 3_600_000);
      await ctx.db.transaction(async (tx) => {
        await tx.insert(share).values({
          id,
          workspaceId: ctx.workspace.id,
          projectId: ctx.project.id,
          secretId: found.id,
          label: found.name,
          createdBy: ctx.user.id,
          expiresAt,
          viewsLeft: input.views,
          sealed: seal(key, payload, `share:${id}`),
        });
        await logActivity(tx, {
          workspaceId: ctx.workspace.id,
          projectId: ctx.project.id,
          secretId: found.id,
          actorId: ctx.user.id,
          action: "share.create",
          label: found.name,
          ip: ctx.ip,
        });
      });
      return { id, key: key.toString("base64url"), expiresAt };
    }),

  list: projectProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: share.id,
        label: share.label,
        secretId: share.secretId,
        expiresAt: share.expiresAt,
        viewsLeft: share.viewsLeft,
        createdAt: share.createdAt,
        createdBy: authUser.email,
      })
      .from(share)
      .leftJoin(authUser, eq(authUser.id, share.createdBy))
      .where(
        and(
          eq(share.projectId, ctx.project.id),
          isNotNull(share.sealed),
          gt(share.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(share.createdAt));
    return { rows, now: new Date() };
  }),

  delete: projectProcedure.input(shareId).mutation(async ({ ctx, input }) => {
    const [found] = await ctx.db
      .select()
      .from(share)
      .where(
        and(eq(share.id, input.shareId), eq(share.projectId, ctx.project.id)),
      );
    if (!found)
      throw new TRPCError({ code: "NOT_FOUND", message: "Link not found." });
    if (found.createdBy !== ctx.user.id && !ctx.access.canEdit) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the creator or an editor can end this link.",
      });
    }
    await ctx.db
      .update(share)
      .set({ sealed: null, viewsLeft: 0 })
      .where(eq(share.id, found.id));
    await logActivity(ctx.db, {
      workspaceId: ctx.workspace.id,
      projectId: ctx.project.id,
      secretId: found.secretId,
      actorId: ctx.user.id,
      action: "share.delete",
      label: found.label,
      ip: ctx.ip,
    });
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
      label: available ? found!.label : null,
      expiresAt: available ? found!.expiresAt : null,
      viewsLeft: available ? found!.viewsLeft : 0,
    };
  }),

  // Public. Uses one view and returns the sealed copy. The browser opens it with the key from the #fragment.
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
      await logActivity(tx, {
        workspaceId: found.workspaceId,
        projectId: found.projectId,
        secretId: found.secretId,
        action: "share.open",
        label: found.label,
        ip: ctx.ip,
      });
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
