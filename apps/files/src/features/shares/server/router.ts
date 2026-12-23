import { z } from "zod/v4";
import {
  createFolder,
  ensurePath,
  getNode,
} from "~/features/nodes/server/service";
import {
  openLink,
  setLink,
  setPerson,
  sharesOf,
} from "~/features/shares/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

const role = z.enum(["view", "edit"]);
const token = z.string().min(10).max(64);

export const sharesRouter = createTRPCRouter({
  get: memberProcedure
    .input(z.object({ nodeId: z.uuid() }))
    .query(({ ctx, input }) => sharesOf(ctx.db, ctx.actor, input.nodeId)),
  setLink: memberProcedure
    .input(z.object({ nodeId: z.uuid(), role: role.nullable() }))
    .mutation(({ ctx, input }) => setLink(ctx.db, ctx.actor, input)),
  setPerson: memberProcedure
    .input(
      z.object({ nodeId: z.uuid(), userId: z.uuid(), role: role.nullable() }),
    )
    .mutation(({ ctx, input }) => setPerson(ctx.db, ctx.actor, input)),

  // A visitor with a link needs no account. An edit link also lets them add folders and files.
  open: publicProcedure
    .input(z.object({ token, folderId: z.uuid().optional() }))
    .query(async ({ ctx, input }) => ({
      ...(await openLink(ctx.db, input)),
      now: new Date(),
    })),
  file: publicProcedure
    .input(z.object({ token, id: z.uuid() }))
    .query(async ({ ctx, input }) => ({
      ...(await getNode(
        ctx.db,
        { kind: "link", token: input.token },
        input.id,
      )),
      now: new Date(),
    })),
  createFolder: publicProcedure
    .input(z.object({ token, parentId: z.uuid(), name: z.string().max(1000) }))
    .mutation(({ ctx, input }) =>
      createFolder(ctx.db, { kind: "link", token: input.token }, input),
    ),
  ensurePath: publicProcedure
    .input(
      z.object({
        token,
        parentId: z.uuid(),
        path: z.array(z.string().max(1000)).max(50),
      }),
    )
    .mutation(({ ctx, input }) =>
      ensurePath(ctx.db, { kind: "link", token: input.token }, input),
    ),
});
