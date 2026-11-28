import type { Failure, Repo } from "~/features/repos/server/service";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { setStatus } from "~/features/checks/server/service";
import {
  CONFIG_FILE,
  jobRuns,
  parseConfig,
} from "~/features/pipelines/server/config";
import { jobs, pipelines, runners } from "~/features/pipelines/server/schema";
import { notifyRunners } from "~/features/pipelines/server/wake";
import { webUrl } from "~/features/repos/server/clone-urls";
import { repoById } from "~/features/repos/server/service";
import { db, first, run, withTransaction } from "~/platform/db";
import { git } from "~/platform/git";

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

const seconds = (d: Date | null) => (d ? Math.floor(d.getTime() / 1000) : null);

export const pipelineUrl = (repo: Repo, id: number) =>
  webUrl(repo.namespace, repo.name, `/pipelines/${id}`);
export const jobUrl = (repo: Repo, id: number) =>
  webUrl(repo.namespace, repo.name, `/jobs/${id}`);

// The commit's pipeline file, or null when it has none.
async function readConfig(dir: string, sha: string) {
  const res = await git(dir, [
    "show",
    "--end-of-options",
    `${sha}:${CONFIG_FILE}`,
  ]);
  return res.ok ? res.stdout.toString("utf8") : null;
}

async function jobsOf(pipelineIds: number[]) {
  if (pipelineIds.length === 0) return [];
  const rows = await db
    .select({
      id: jobs.id,
      pipelineId: jobs.pipelineId,
      name: jobs.name,
      stage: jobs.stage,
      stageIndex: jobs.stageIndex,
      state: jobs.state,
      image: jobs.image,
      exitCode: jobs.exitCode,
      logSize: jobs.logSize,
      createdAt: jobs.createdAt,
      startedAt: jobs.startedAt,
      finishedAt: jobs.finishedAt,
      runnerName: runners.name,
    })
    .from(jobs)
    .leftJoin(runners, eq(runners.id, jobs.runnerId))
    .where(inArray(jobs.pipelineId, pipelineIds))
    .orderBy(asc(jobs.stageIndex), asc(jobs.id));
  return rows.map((j) => ({
    id: j.id,
    pipelineId: j.pipelineId,
    name: j.name,
    stage: j.stage,
    stageIndex: j.stageIndex,
    state: j.state,
    image: j.image || undefined,
    exitCode: j.exitCode ?? undefined,
    logSize: j.logSize,
    createdAt: seconds(j.createdAt) ?? 0,
    startedAt: seconds(j.startedAt),
    finishedAt: seconds(j.finishedAt),
    runnerName: j.runnerName ?? undefined,
  }));
}

export type Job = Awaited<ReturnType<typeof jobsOf>>[number];

const pipelineColumns = {
  id: pipelines.id,
  repoId: pipelines.repoId,
  ref: pipelines.ref,
  sha: pipelines.sha,
  state: pipelines.state,
  error: pipelines.error,
  triggeredBy: user.username,
  createdAt: pipelines.createdAt,
  startedAt: pipelines.startedAt,
  finishedAt: pipelines.finishedAt,
};

async function withJobs(
  rows: {
    id: number;
    repoId: number;
    ref: string;
    sha: string;
    state: (typeof pipelines.$inferSelect)["state"];
    error: string;
    triggeredBy: string | null;
    createdAt: Date;
    startedAt: Date | null;
    finishedAt: Date | null;
  }[],
) {
  const all = await jobsOf(rows.map((r) => r.id));
  return rows.map((p) => ({
    id: p.id,
    repoId: p.repoId,
    ref: p.ref,
    sha: p.sha,
    state: p.state,
    error: p.error || undefined,
    triggeredBy:
      p.triggeredBy === null || p.triggeredBy === ""
        ? undefined
        : p.triggeredBy,
    createdAt: seconds(p.createdAt) ?? 0,
    startedAt: seconds(p.startedAt),
    finishedAt: seconds(p.finishedAt),
    jobs: all.filter((j) => j.pipelineId === p.id),
  }));
}

export type Pipeline = Awaited<ReturnType<typeof withJobs>>[number];

export async function getPipeline(repoId: number, id: number) {
  if (!Number.isSafeInteger(id)) return null;
  const rows = await db
    .select(pipelineColumns)
    .from(pipelines)
    .leftJoin(user, eq(user.id, pipelines.triggerUserId))
    .where(and(eq(pipelines.id, id), eq(pipelines.repoId, repoId)))
    .limit(1);
  const [p] = await withJobs(rows);
  return p ?? null;
}

export async function getJob(repoId: number, id: number) {
  if (!Number.isSafeInteger(id)) return null;
  const [row] = await db
    .select({ pipelineId: jobs.pipelineId })
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.repoId, repoId)))
    .limit(1);
  if (!row) return null;
  const list = await jobsOf([row.pipelineId]);
  return list.find((j) => j.id === id) ?? null;
}

// The last 50 pipelines of the repo, newest first. A ref limits it to one branch or tag.
export async function listPipelines(repoId: number, ref = "") {
  const byRef = ref
    ? or(
        eq(pipelines.ref, ref),
        eq(pipelines.ref, `refs/heads/${ref}`),
        eq(pipelines.ref, `refs/tags/${ref}`),
      )
    : undefined;
  const rows = await db
    .select(pipelineColumns)
    .from(pipelines)
    .leftJoin(user, eq(user.id, pipelines.triggerUserId))
    .where(and(eq(pipelines.repoId, repoId), byRef))
    .orderBy(desc(pipelines.id))
    .limit(50);
  return withJobs(rows);
}

const checkStates = {
  created: { state: "pending", description: "Waiting for an earlier stage" },
  pending: { state: "pending", description: "Waiting for a runner" },
  running: { state: "pending", description: "Running" },
  success: { state: "success", description: "Passed" },
  failed: { state: "failure", description: "Failed" },
  canceled: { state: "error", description: "Canceled" },
  skipped: {
    state: "error",
    description: "Skipped because an earlier job failed",
  },
} as const;

// Mirrors each job as a ci/<job> commit status, so commits and merge requests show it like any other CI.
async function reportJobs(repo: Repo, p: Pipeline) {
  for (const j of p.jobs) {
    const look = checkStates[j.state];
    await setStatus(repo.id, null, p.sha, {
      state: look.state,
      context: `ci/${j.name}`,
      description: look.description,
      targetUrl: jobUrl(repo, j.id),
    });
  }
}

async function create(
  repo: Repo,
  ref: string,
  sha: string,
  userId: string | null,
  src: string,
) {
  const parsed = parseConfig(src);
  const now = new Date();
  if (!parsed.ok) {
    // A broken file still shows as a failed pipeline, so the author sees why nothing ran.
    const [row] = await db
      .insert(pipelines)
      .values({
        repoId: repo.id,
        ref,
        sha,
        state: "failed",
        triggerUserId: userId,
        error: parsed.error,
        createdAt: now,
        finishedAt: now,
      })
      .returning({ id: pipelines.id });
    if (!row) throw new Error("The new pipeline is missing.");
    await setStatus(repo.id, null, sha, {
      state: "failure",
      context: "ci/pipeline",
      description: parsed.error.slice(0, 300),
      targetUrl: pipelineUrl(repo, row.id),
    });
    return getPipeline(repo.id, row.id);
  }
  const { config } = parsed;
  const stageOf = new Map(config.stages.map((s, i) => [s, i]));
  const name = ref.replace(/^refs\/(heads|tags)\//, "");
  const specs = config.jobs.filter((j) => jobRuns(j, name));
  if (specs.length === 0) return null;
  const firstStage = Math.min(...specs.map((j) => stageOf.get(j.stage) ?? 0));
  const pipelineId = await withTransaction(function* (tx) {
    const row = yield* first(
      tx
        .insert(pipelines)
        .values({
          repoId: repo.id,
          ref,
          sha,
          state: "pending",
          triggerUserId: userId,
          createdAt: now,
        })
        .returning({ id: pipelines.id }),
    );
    if (!row) throw new Error("The new pipeline is missing.");
    yield* run(
      tx.insert(jobs).values(
        specs.map((j) => {
          const stageIndex = stageOf.get(j.stage) ?? 0;
          return {
            pipelineId: row.id,
            repoId: repo.id,
            name: j.name,
            stage: j.stage,
            stageIndex,
            image: j.image || config.image,
            script: JSON.stringify(j.script),
            variables: JSON.stringify({ ...config.variables, ...j.variables }),
            state:
              stageIndex === firstStage
                ? ("pending" as const)
                : ("created" as const),
            createdAt: now,
          };
        }),
      ),
    );
    return row.id;
  });
  const p = await getPipeline(repo.id, pipelineId);
  if (p) await reportJobs(repo, p);
  notifyRunners();
  return p;
}

// Starts a pipeline when the pushed commit has a pipeline file. Null when it has none or no job runs.
export async function createForPush(
  repo: Repo,
  ref: string,
  sha: string,
  userId: string,
) {
  const src = await readConfig(repo.dir, sha);
  return src === null ? null : create(repo, ref, sha, userId, src);
}

// Starts a pipeline for the current commit of a branch, for the "Run pipeline" button.
export async function runForBranch(repo: Repo, userId: string, branch: string) {
  const res = await git(repo.dir, [
    "rev-parse",
    "--verify",
    "--quiet",
    "--end-of-options",
    `refs/heads/${branch}^{commit}`,
  ]);
  if (!res.ok || branch.startsWith("-"))
    return fail(400, "No branch with that name");
  const sha = res.stdout.toString("utf8").trim();
  const src = await readConfig(repo.dir, sha);
  if (src === null) return fail(400, `The branch has no ${CONFIG_FILE} file`);
  const p = await create(repo, `refs/heads/${branch}`, sha, userId, src);
  if (!p) return fail(400, "No job in the pipeline file runs for this branch");
  return { ok: true as const, pipeline: p };
}

// Starts a new pipeline for the same commit.
export async function retryPipeline(repo: Repo, userId: string, id: number) {
  const old = await getPipeline(repo.id, id);
  if (!old) return fail(404, "Not found");
  const src = await readConfig(repo.dir, old.sha);
  if (src === null) return fail(400, `The commit has no ${CONFIG_FILE} file`);
  const p = await create(repo, old.ref, old.sha, userId, src);
  if (!p) return fail(400, "No job in the pipeline file runs for this ref");
  return { ok: true as const, pipeline: p };
}

// Stops waiting jobs at once. Running jobs get a cancel flag that the runner sees on its next log upload.
export async function cancelPipeline(repo: Repo, id: number) {
  const p = await getPipeline(repo.id, id);
  if (!p) return fail(404, "Not found");
  await withTransaction(function* (tx) {
    yield* run(
      tx
        .update(jobs)
        .set({ state: "canceled", finishedAt: new Date() })
        .where(
          and(
            eq(jobs.pipelineId, p.id),
            inArray(jobs.state, ["created", "pending"]),
          ),
        ),
    );
    yield* run(
      tx
        .update(jobs)
        .set({ cancelRequested: true })
        .where(and(eq(jobs.pipelineId, p.id), eq(jobs.state, "running"))),
    );
  });
  await advance(p.id);
  return { ok: true as const };
}

// Moves the pipeline on after a job changed: it opens the next stage, skips stages after a failure,
// sets the pipeline state, and reports the jobs as commit statuses.
export async function advance(pipelineId: number) {
  const now = new Date();
  // The read and the writes share one transaction, so two jobs that finish at once cannot both
  // open the next stage or leave the pipeline in a stale state.
  const outcome = await withTransaction(function* (tx) {
    const row = yield* first(
      tx
        .select({ repoId: pipelines.repoId })
        .from(pipelines)
        .where(eq(pipelines.id, pipelineId)),
    );
    if (!row) return null;
    const list = yield* run(
      tx
        .select({
          state: jobs.state,
          stageIndex: jobs.stageIndex,
          startedAt: jobs.startedAt,
        })
        .from(jobs)
        .where(eq(jobs.pipelineId, pipelineId)),
    );
    let active = list.some(
      (j) => j.state === "pending" || j.state === "running",
    );
    let woke = false;
    const failed = list.some((j) => j.state === "failed");
    const canceled = list.some((j) => j.state === "canceled");
    const started = list.some((j) => j.startedAt !== null);
    if (!active) {
      const waiting = list.filter((j) => j.state === "created");
      if (waiting.length > 0) {
        const next = Math.min(...waiting.map((j) => j.stageIndex));
        if (failed || canceled) {
          yield* run(
            tx
              .update(jobs)
              .set({ state: "skipped", finishedAt: now })
              .where(
                and(eq(jobs.pipelineId, pipelineId), eq(jobs.state, "created")),
              ),
          );
        } else {
          yield* run(
            tx
              .update(jobs)
              .set({ state: "pending" })
              .where(
                and(
                  eq(jobs.pipelineId, pipelineId),
                  eq(jobs.state, "created"),
                  eq(jobs.stageIndex, next),
                ),
              ),
          );
          active = true;
          woke = true;
        }
      }
    }
    const state = active
      ? started
        ? "running"
        : "pending"
      : failed
        ? "failed"
        : canceled
          ? "canceled"
          : "success";
    if (active) {
      yield* run(
        tx
          .update(pipelines)
          .set({ state, finishedAt: null })
          .where(eq(pipelines.id, pipelineId)),
      );
      if (started)
        yield* run(
          tx
            .update(pipelines)
            .set({ startedAt: now })
            .where(
              and(eq(pipelines.id, pipelineId), isNull(pipelines.startedAt)),
            ),
        );
    } else {
      yield* run(
        tx
          .update(pipelines)
          .set({ state, finishedAt: now })
          .where(eq(pipelines.id, pipelineId)),
      );
    }
    return { repoId: row.repoId, woke };
  });
  if (!outcome) return;
  if (outcome.woke) notifyRunners();
  const repo = await repoById(outcome.repoId);
  const p = repo ? await getPipeline(repo.id, pipelineId) : null;
  if (repo && p) await reportJobs(repo, p);
}
