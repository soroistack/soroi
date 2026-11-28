import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { logActivity } from "~/features/activity/server/log";
import { cleanSecret, secretInput } from "~/features/secrets/secret-kinds";
import { EXPORT_FORMATS, toCsv } from "~/features/secrets/server/export-csv";
import { findSecret } from "~/features/secrets/server/find-secret";
import { openFields, sealFields } from "~/features/secrets/server/sealing";
import { project, projectAccess, secret } from "~/platform/schema";
import {
  createTRPCRouter,
  editProcedure,
  memberProcedure,
  projectProcedure,
} from "~/platform/trpc";

const secretId = z.object({ secretId: z.uuid() });

export const secretsRouter = createTRPCRouter({
  list: projectProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: secret.id,
        kind: secret.kind,
        name: secret.name,
        url: secret.url,
        username: secret.username,
        updatedAt: secret.updatedAt,
      })
      .from(secret)
      .where(eq(secret.projectId, ctx.project.id))
      .orderBy(asc(secret.name));
    return {
      project: { id: ctx.project.id, name: ctx.project.name },
      canEdit: ctx.access.canEdit,
      isAdmin: ctx.role !== "member",
      secrets: rows,
      now: new Date(),
    };
  }),

  // Every hidden value leaves the server through here, and every call is logged.
  reveal: projectProcedure
    .input(secretId.extend({ purpose: z.enum(["reveal", "copy"]) }))
    .mutation(async ({ ctx, input }) => {
      const found = await findSecret(ctx.db, ctx.project.id, input.secretId);
      const fields = openFields(ctx.project, found.id, found.sealed);
      await logActivity(ctx.db, {
        workspaceId: ctx.workspace.id,
        projectId: ctx.project.id,
        secretId: found.id,
        actorId: ctx.user.id,
        action: input.purpose === "copy" ? "secret.copy" : "secret.reveal",
        label: found.name,
        ip: ctx.ip,
      });
      return {
        id: found.id,
        kind: found.kind,
        name: found.name,
        url: found.url,
        username: found.username,
        fields,
      };
    }),

  create: editProcedure.input(secretInput).mutation(async ({ ctx, input }) => {
    const clean = cleanSecret(input);
    const id = randomUUID();
    await ctx.db.transaction(async (tx) => {
      await tx.insert(secret).values({
        id,
        projectId: ctx.project.id,
        kind: clean.kind,
        name: clean.name,
        url: clean.url,
        username: clean.username,
        sealed: sealFields(ctx.project, id, clean.fields),
        createdBy: ctx.user.id,
        updatedBy: ctx.user.id,
      });
      await logActivity(tx, {
        workspaceId: ctx.workspace.id,
        projectId: ctx.project.id,
        secretId: id,
        actorId: ctx.user.id,
        action: "secret.create",
        label: clean.name,
        ip: ctx.ip,
      });
    });
    return { id };
  }),

  update: editProcedure
    .input(secretId.and(secretInput))
    .mutation(async ({ ctx, input }) => {
      const found = await findSecret(ctx.db, ctx.project.id, input.secretId);
      const clean = cleanSecret(input);
      const before = openFields(ctx.project, found.id, found.sealed);
      // Only a change of a hidden value counts as a rotation.
      const valueChanged =
        JSON.stringify(before) !== JSON.stringify(clean.fields);
      const now = new Date();
      await ctx.db.transaction(async (tx) => {
        await tx
          .update(secret)
          .set({
            kind: clean.kind,
            name: clean.name,
            url: clean.url,
            username: clean.username,
            sealed: sealFields(ctx.project, found.id, clean.fields),
            updatedBy: ctx.user.id,
            updatedAt: now,
            ...(valueChanged ? { valueChangedAt: now } : {}),
          })
          .where(eq(secret.id, found.id));
        await logActivity(tx, {
          workspaceId: ctx.workspace.id,
          projectId: ctx.project.id,
          secretId: found.id,
          actorId: ctx.user.id,
          action: "secret.update",
          label: clean.name,
          ip: ctx.ip,
        });
      });
      return { valueChanged };
    }),

  delete: editProcedure.input(secretId).mutation(async ({ ctx, input }) => {
    const found = await findSecret(ctx.db, ctx.project.id, input.secretId);
    await ctx.db.transaction(async (tx) => {
      await tx.delete(secret).where(eq(secret.id, found.id));
      await logActivity(tx, {
        workspaceId: ctx.workspace.id,
        projectId: ctx.project.id,
        secretId: found.id,
        actorId: ctx.user.id,
        action: "secret.delete",
        label: found.name,
        ip: ctx.ip,
      });
    });
    return { ok: true };
  }),

  // A CSV for the person's own password manager. Logs one export per secret.
  exportCsv: projectProcedure
    .input(
      z.object({
        format: z.enum(EXPORT_FORMATS),
        secretIds: z.array(z.uuid()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const rows = await ctx.db
        .select()
        .from(secret)
        .where(
          and(
            eq(secret.projectId, ctx.project.id),
            input.secretIds ? inArray(secret.id, input.secretIds) : undefined,
          ),
        )
        .orderBy(asc(secret.name));
      const csv = toCsv(
        input.format,
        rows.map((row) => ({
          ...row,
          fields: openFields(ctx.project, row.id, row.sealed),
        })),
      );
      await logActivity(
        ctx.db,
        rows.map((row) => ({
          workspaceId: ctx.workspace.id,
          projectId: ctx.project.id,
          secretId: row.id,
          actorId: ctx.user.id,
          action: "secret.export" as const,
          label: row.name,
          ip: ctx.ip,
        })),
      );
      const slug = ctx.project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      return {
        filename: `${slug}-${input.format}.csv`,
        csv,
        count: rows.length,
      };
    }),

  // For the ⌘K search: every secret the person can open, without hidden values.
  search: memberProcedure.query(({ ctx }) =>
    ctx.db
      .select({
        id: secret.id,
        kind: secret.kind,
        name: secret.name,
        username: secret.username,
        projectId: project.id,
        projectName: project.name,
      })
      .from(secret)
      .innerJoin(project, eq(project.id, secret.projectId))
      .innerJoin(
        projectAccess,
        and(
          eq(projectAccess.projectId, project.id),
          eq(projectAccess.userId, ctx.user.id),
          isNull(projectAccess.revokedAt),
        ),
      )
      .where(eq(project.workspaceId, ctx.workspace.id))
      .orderBy(asc(project.name), asc(secret.name)),
  ),
});
