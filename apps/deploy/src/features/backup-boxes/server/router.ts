import type { TRPCContext } from "~/platform/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { operatorCan } from "~/features/admin/server/operator-procedure";
import {
  createBackupBoxInput,
  registerBackupBoxInput,
  updateBackupBoxInput,
} from "~/features/backup-boxes/backup-boxes";
import {
  createBackupBox,
  defaultBackupBoxDeps,
  foldersToClean,
  listBackupBoxesOfProject,
  recordBoxEvent,
  registerBackupBox,
  updateBackupBox,
} from "~/features/backup-boxes/server/service";
import { createTRPCRouter } from "~/platform/trpc";

const projectIdInput = z.object({ projectId: z.uuid() });

function requestMeta(ctx: Pick<TRPCContext, "headers">) {
  return {
    ip: ctx.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: ctx.headers.get("user-agent"),
  };
}

function boxError(
  result: { reason: "not_found" } | { reason: "invalid"; message: string },
) {
  return result.reason === "not_found"
    ? new TRPCError({ code: "NOT_FOUND" })
    : new TRPCError({ code: "BAD_REQUEST", message: result.message });
}

// Operator console: the Storage Boxes that hold shared Postgres backups. They live in "backups" projects.
export const backupBoxesRouter = createTRPCRouter({
  list: operatorCan("projects.view")
    .input(projectIdInput)
    .query(async ({ ctx, input }) => {
      const boxes = await listBackupBoxesOfProject(ctx.db, input.projectId);
      return {
        boxes: boxes.map((box) => ({
          id: box.id,
          hetznerId: box.hetznerId,
          name: box.name,
          location: box.location,
          host: box.host,
          capacityBytes: box.capacityBytes,
          usedBytes: box.usedBytes,
          subaccountCount: box.subaccountCount,
          subaccountLimit: box.subaccountLimit,
          hostKeys: box.hostKeys,
          acceptsAccounts: box.acceptsAccounts,
          takesAccounts: box.takesAccounts,
          snapshotPlanEnabled: box.snapshotPlanEnabled,
        })),
        leftovers: await foldersToClean(
          ctx.db,
          boxes.map((box) => box.id),
        ),
      };
    }),
  register: operatorCan("projects.manage")
    .input(registerBackupBoxInput)
    .mutation(async ({ ctx, input }) => {
      const result = await registerBackupBox(
        ctx.db,
        input,
        await defaultBackupBoxDeps(),
      );
      if (!result.ok) throw boxError(result);
      await recordBoxEvent(ctx.db, {
        actor: ctx.user,
        type: "backup_box.added",
        box: result.box,
        ...requestMeta(ctx),
      });
      return { id: result.box.id };
    }),
  create: operatorCan("projects.manage")
    .input(createBackupBoxInput)
    .mutation(async ({ ctx, input }) => {
      const result = await createBackupBox(
        ctx.db,
        input,
        await defaultBackupBoxDeps(),
      );
      if (!result.ok) throw boxError(result);
      await recordBoxEvent(ctx.db, {
        actor: ctx.user,
        type: "backup_box.added",
        box: result.box,
        ...requestMeta(ctx),
      });
      return { id: result.box.id };
    }),
  update: operatorCan("projects.manage")
    .input(updateBackupBoxInput)
    .mutation(async ({ ctx, input }) => {
      const result = await updateBackupBox(ctx.db, input);
      if (!result.ok) throw boxError(result);
      await recordBoxEvent(ctx.db, {
        actor: ctx.user,
        type: "backup_box.updated",
        box: result.box,
        ...requestMeta(ctx),
      });
      return { id: result.box.id };
    }),
});
