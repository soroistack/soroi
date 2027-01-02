import type { Viewer } from "~/features/accounts/accounts";
import { z } from "zod/v4";
import { CONFIG_FILE } from "~/features/pipelines/server/config";
import {
  deleteRunner,
  listRunners,
  manageableRunner,
  pushableProjects,
  readLog,
  registrationToken,
  resetRegistrationToken,
  setRunnerProjects,
  sumUsage,
  waitingJobs,
} from "~/features/pipelines/server/runners";
import {
  cancelPipeline,
  getJob,
  getPipeline,
  listPipelines,
  retryPipeline,
  runForBranch,
} from "~/features/pipelines/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { findRepo } from "~/features/repos/server/service";
import { env } from "~/platform/env";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  publicProcedure,
  recentSignInProcedure,
  trpcError,
} from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });
const idInput = repoInput.extend({ id: z.number().int() });

async function readable(viewer: Viewer | null, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  if (!found) throw trpcError("NOT_FOUND", "Not found");
  return {
    ...found,
    canRun: roleAtLeast(found.role, "write") && !found.repo.mirrorUrl,
  };
}

async function runnable(viewer: Viewer, ns: string, name: string) {
  const found = await readable(viewer, ns, name);
  if (!found.canRun) throw trpcError("FORBIDDEN", "You do not have access");
  return found.repo;
}

export const pipelinesRouter = createTRPCRouter({
  list: publicProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const { repo, canRun } = await readable(ctx.viewer, input.ns, input.name);
    return {
      pipelines: await listPipelines(repo.id),
      canRun,
      configFile: CONFIG_FILE,
    };
  }),

  get: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { repo, canRun } = await readable(ctx.viewer, input.ns, input.name);
    const pipeline = await getPipeline(repo.id, input.id);
    if (!pipeline) throw trpcError("NOT_FOUND", "Not found");
    return { pipeline, canRun };
  }),

  job: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { repo, canRun } = await readable(ctx.viewer, input.ns, input.name);
    const job = await getJob(repo.id, input.id);
    const pipeline = job ? await getPipeline(repo.id, job.pipelineId) : null;
    if (!job || !pipeline) throw trpcError("NOT_FOUND", "Not found");
    const log = (await readLog(job.id, 0)).toString("utf8");
    return { job, pipeline, log, canRun };
  }),

  run: protectedProcedure
    .input(repoInput.extend({ ref: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const repo = await runnable(ctx.viewer, input.ns, input.name);
      const res = await runForBranch(repo, ctx.viewer.id, input.ref);
      if (!res.ok) throw failure(res);
      return { id: res.pipeline.id };
    }),

  cancel: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const repo = await runnable(ctx.viewer, input.ns, input.name);
    const res = await cancelPipeline(repo, input.id);
    if (!res.ok) throw failure(res);
    return { ok: true };
  }),

  retry: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const repo = await runnable(ctx.viewer, input.ns, input.name);
    const res = await retryPipeline(repo, ctx.viewer.id, input.id);
    if (!res.ok) throw failure(res);
    return { id: res.pipeline.id };
  }),
});

// Everything on the Runners page: the viewer's runners, their usage, the token to add one, and the
// projects a runner can be pointed at.
export const runnersRouter = createTRPCRouter({
  view: protectedProcedure.query(async ({ ctx }) => {
    const { viewer } = ctx;
    const [token, list, projects, waiting] = await Promise.all([
      ctx.recentSignIn ? registrationToken(viewer.id) : null,
      listRunners(viewer.id, viewer.isAdmin),
      pushableProjects(viewer),
      waitingJobs(viewer.id, viewer.isAdmin),
    ]);
    return {
      token,
      runners: list,
      usage: sumUsage(list, waiting),
      projects,
      isAdmin: viewer.isAdmin,
      baseUrl: env.PLAINGIT_URL,
    };
  }),

  resetToken: recentSignInProcedure.mutation(async ({ ctx }) => ({
    token: await resetRegistrationToken(ctx.viewer.id),
  })),

  remove: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const runner = await manageableRunner(ctx.viewer, input.id);
      if (!runner) throw trpcError("NOT_FOUND", "Not found");
      await deleteRunner(runner.id);
      return { ok: true };
    }),

  setProjects: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        scope: z.string(),
        repoIds: z.array(z.number().int()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const runner = await manageableRunner(ctx.viewer, input.id);
      if (!runner) throw trpcError("NOT_FOUND", "Not found");
      const res = await setRunnerProjects(
        ctx.viewer,
        runner.id,
        input.scope,
        input.repoIds,
      );
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),
});
