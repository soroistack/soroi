import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { resolve } from "~/features/dav/server/tree";
import { linkedFiles } from "~/features/linked/server/linked";
import {
  createFolder,
  deleteForever,
  emptyTrash,
  ensurePath,
  getNode,
  listMyFiles,
  listSharedWithMe,
  listTrash,
  moveNodes,
  openFolder,
  renameNode,
  restoreNodes,
  searchNodes,
  trashNodes,
} from "~/features/nodes/server/service";
import { usage } from "~/features/uploads/server/upload";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.uuid();
const ids = z.object({ ids: z.array(id).min(1).max(500) });
const name = z.string().max(1000);

export const nodesRouter = createTRPCRouter({
  myFiles: memberProcedure.query(async ({ ctx }) => ({
    items: await listMyFiles(ctx.db, ctx.actor),
    now: new Date(),
  })),
  folder: memberProcedure
    .input(z.object({ folderId: id }))
    .query(async ({ ctx, input }) => ({
      ...(await openFolder(ctx.db, ctx.actor, input.folderId)),
      now: new Date(),
    })),
  get: memberProcedure
    .input(z.object({ id }))
    .query(async ({ ctx, input }) => ({
      ...(await getNode(ctx.db, ctx.actor, input.id)),
      now: new Date(),
    })),
  // A file by its WebDAV path, like `My files/Signing/a.pdf`. Burrow opens pages by path.
  byPath: memberProcedure
    .input(z.object({ path: z.string().min(1).max(4000) }))
    .query(async ({ ctx, input }) => {
      const target = await resolve(
        ctx.db,
        ctx.actor,
        input.path.split("/").filter(Boolean),
      );
      if (target?.kind !== "node" || target.entry.kind !== "file")
        throw new TRPCError({ code: "NOT_FOUND", message: "No such file." });
      return {
        ...(await getNode(ctx.db, ctx.actor, target.entry.id)),
        now: new Date(),
      };
    }),
  shared: memberProcedure.query(async ({ ctx }) => ({
    items: await listSharedWithMe(ctx.db, ctx.actor),
    now: new Date(),
  })),
  trash: memberProcedure.query(async ({ ctx }) => ({
    items: await listTrash(ctx.db, ctx.actor),
    now: new Date(),
  })),
  linked: memberProcedure.query(async ({ ctx }) => ({
    items: await linkedFiles(ctx.db, ctx.actor.workspaceId),
    now: new Date(),
  })),
  search: memberProcedure
    .input(z.object({ query: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const [items, linked] = await Promise.all([
        searchNodes(ctx.db, ctx.actor, input.query, 30),
        input.query.trim()
          ? linkedFiles(ctx.db, ctx.actor.workspaceId, input.query.trim())
          : [],
      ]);
      return { items, linked: linked.slice(0, 20), now: new Date() };
    }),
  usage: memberProcedure.query(({ ctx }) =>
    usage(ctx.db, ctx.actor.workspaceId),
  ),
  createFolder: memberProcedure
    .input(z.object({ parentId: id.nullable(), name }))
    .mutation(({ ctx, input }) => createFolder(ctx.db, ctx.actor, input)),
  ensurePath: memberProcedure
    .input(
      z.object({
        parentId: id.nullable(),
        path: z.array(name).max(50),
      }),
    )
    .mutation(({ ctx, input }) => ensurePath(ctx.db, ctx.actor, input)),
  rename: memberProcedure
    .input(z.object({ id, name }))
    .mutation(({ ctx, input }) => renameNode(ctx.db, ctx.actor, input)),
  move: memberProcedure
    .input(ids.extend({ parentId: id.nullable() }))
    .mutation(({ ctx, input }) => moveNodes(ctx.db, ctx.actor, input)),
  trashItems: memberProcedure
    .input(ids)
    .mutation(({ ctx, input }) => trashNodes(ctx.db, ctx.actor, input)),
  restore: memberProcedure
    .input(ids)
    .mutation(({ ctx, input }) => restoreNodes(ctx.db, ctx.actor, input)),
  deleteForever: memberProcedure
    .input(ids)
    .mutation(({ ctx, input }) => deleteForever(ctx.db, ctx.actor, input)),
  emptyTrash: memberProcedure.mutation(({ ctx }) =>
    emptyTrash(ctx.db, ctx.actor),
  ),
});
