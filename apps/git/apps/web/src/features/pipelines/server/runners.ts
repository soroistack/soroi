import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Viewer } from "~/features/accounts/accounts";
import type { Failure } from "~/features/repos/server/service";
import {
  and,
  asc,
  count,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { queueAccessNotice } from "~/features/accounts/server/soroi";
import { refName } from "~/features/pipelines/server/config";
import {
  jobs,
  pipelines,
  runnerProjects,
  runners,
  runnerTokens,
} from "~/features/pipelines/server/schema";
import {
  advance,
  jobUrl,
  pipelineUrl,
} from "~/features/pipelines/server/service";
import {
  currentGeneration,
  notifyRunners,
  sleepUntilWoken,
} from "~/features/pipelines/server/wake";
import { roleAtLeast } from "~/features/repos/repos";
import { namespaces, repos } from "~/features/repos/server/schema";
import {
  listForViewer,
  ownedRepoIds,
  pushableRepoIds,
  repoById,
  roleFor,
} from "~/features/repos/server/service";
import { db, run, withTransaction } from "~/platform/db";
import { env } from "~/platform/env";
import { hashSecret, newSecret } from "~/platform/secret-token";

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

const maxLogBytes = 32 * 1024 * 1024;
// A runner that asked for work in the last two minutes is online. Idle runners ask every 25 seconds.
const onlineWindowMs = 120_000;
// How long a job request waits for work.
const pollWaitMs = 25_000;

const seconds = (d: Date | null) => (d ? Math.floor(d.getTime() / 1000) : null);

function logPath(jobId: number) {
  return join(resolve(env.PLAINGIT_DATA), "logs", `${jobId}.log`);
}

// The user's token for registering runners. The first call makes one.
export async function registrationToken(userId: string) {
  const [row] = await db
    .select({ token: runnerTokens.token })
    .from(runnerTokens)
    .where(eq(runnerTokens.userId, userId))
    .limit(1);
  return row?.token ?? resetRegistrationToken(userId);
}

// A new token. Runners that already registered keep working.
export async function resetRegistrationToken(userId: string) {
  const token = newSecret("pgrt_");
  await db
    .insert(runnerTokens)
    .values({ userId, token })
    .onConflictDoUpdate({ target: runnerTokens.userId, set: { token } });
  return token;
}

export interface RegisterInput {
  token: string;
  name: string;
  labels: string[];
  executor: string;
  version: string;
}

export async function registerRunner(input: RegisterInput) {
  if (!input.token.startsWith("pgrt_"))
    return fail(401, "Unknown registration token");
  const [owner] = await db
    .select({ userId: runnerTokens.userId })
    .from(runnerTokens)
    .where(eq(runnerTokens.token, input.token))
    .limit(1);
  if (!owner) return fail(401, "Unknown registration token");
  const name = input.name.trim();
  if (name === "" || name.length > 80)
    return fail(400, "Give the runner a name, up to 80 characters");
  const token = newSecret("pgr_");
  const now = new Date();
  const [row] = await db
    .insert(runners)
    .values({
      name,
      labels: input.labels.join(","),
      executor: input.executor,
      version: input.version,
      tokenHash: hashSecret(token),
      lastSeenAt: now,
      createdAt: now,
      ownerUserId: owner.userId,
      scope: "all",
    })
    .returning({ id: runners.id });
  if (!row) throw new Error("The new runner is missing.");
  await queueAccessNotice(owner.userId, "runner", name);
  return { ok: true as const, id: row.id, token };
}

// The repos the viewer can push to. Only these can be given to a runner.
export async function pushableProjects(viewer: Viewer) {
  const list = await listForViewer(viewer);
  const out: { id: number; fullName: string }[] = [];
  for (const repo of list) {
    if (repo.mirrorUrl) continue;
    if (roleAtLeast(await roleFor(viewer, repo), "write"))
      out.push({ id: repo.id, fullName: `${repo.namespace}/${repo.name}` });
  }
  return out;
}

async function runnerProjectRefs(runnerId: number) {
  const rows = await db
    .select({ id: repos.id, namespace: namespaces.slug, name: repos.name })
    .from(runnerProjects)
    .innerJoin(repos, eq(repos.id, runnerProjects.repoId))
    .innerJoin(namespaces, eq(namespaces.id, repos.namespaceId))
    .where(eq(runnerProjects.runnerId, runnerId));
  return rows
    .map((r) => ({ id: r.id, fullName: `${r.namespace}/${r.name}` }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

async function runningJobs(runnerId: number) {
  const rows = await db
    .select({
      jobId: jobs.id,
      name: jobs.name,
      pipelineId: jobs.pipelineId,
      namespace: namespaces.slug,
      repo: repos.name,
      startedAt: jobs.startedAt,
    })
    .from(jobs)
    .innerJoin(repos, eq(repos.id, jobs.repoId))
    .innerJoin(namespaces, eq(namespaces.id, repos.namespaceId))
    .where(and(eq(jobs.runnerId, runnerId), eq(jobs.state, "running")))
    .orderBy(asc(jobs.id));
  return rows.map((r) => ({
    jobId: r.jobId,
    name: r.name,
    pipelineId: r.pipelineId,
    repo: `${r.namespace}/${r.repo}`,
    startedAt: seconds(r.startedAt) ?? 0,
  }));
}

// The share of the last 24 hours a runner spent on jobs, 0 to 100, per job slot. Each job counts only
// the part that falls inside the window.
async function busy24h(runnerId: number, capacity: number) {
  const now = Date.now();
  const from = now - 86_400_000;
  const rows = await db
    .select({ startedAt: jobs.startedAt, finishedAt: jobs.finishedAt })
    .from(jobs)
    .where(
      and(
        eq(jobs.runnerId, runnerId),
        isNotNull(jobs.startedAt),
        or(isNull(jobs.finishedAt), gt(jobs.finishedAt, new Date(from))),
      ),
    );
  let busy = 0;
  for (const r of rows) {
    const start = Math.max(r.startedAt?.getTime() ?? now, from);
    const end = Math.min(r.finishedAt?.getTime() ?? now, now);
    if (end > start) busy += end - start;
  }
  return Math.min(
    100,
    Math.floor((busy * 100) / (86_400_000 * Math.max(1, capacity))),
  );
}

// The runners a user owns. With withInstance, also the runners that build the whole instance, for admins.
export async function listRunners(userId: string, withInstance: boolean) {
  const rows = await db
    .select({
      id: runners.id,
      name: runners.name,
      labels: runners.labels,
      executor: runners.executor,
      version: runners.version,
      capacity: runners.capacity,
      lastSeenAt: runners.lastSeenAt,
      createdAt: runners.createdAt,
      scope: runners.scope,
      owner: user.username,
    })
    .from(runners)
    .leftJoin(user, eq(user.id, runners.ownerUserId))
    .where(
      withInstance
        ? or(eq(runners.ownerUserId, userId), eq(runners.scope, "instance"))
        : eq(runners.ownerUserId, userId),
    )
    .orderBy(asc(runners.id));
  const now = Date.now();
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      name: r.name,
      labels: r.labels ? r.labels.split(",") : [],
      executor: r.executor,
      version: r.version,
      capacity: r.capacity,
      lastSeenAt: seconds(r.lastSeenAt),
      createdAt: seconds(r.createdAt) ?? 0,
      online:
        r.lastSeenAt !== null && now - r.lastSeenAt.getTime() < onlineWindowMs,
      owner: r.owner ?? "",
      scope: r.scope,
      projects: await runnerProjectRefs(r.id),
      busy24h: await busy24h(r.id, r.capacity),
      running: await runningJobs(r.id),
    })),
  );
}

export type Runner = Awaited<ReturnType<typeof listRunners>>[number];

// What is online, how many job slots are in use, and what waits.
export function sumUsage(list: Runner[], waitingJobs: number) {
  let online = 0;
  let slots = 0;
  let slotsInUse = 0;
  for (const r of list) {
    if (!r.online) continue;
    online++;
    slots += Math.max(1, r.capacity);
    slotsInUse += r.running.length;
  }
  return {
    online,
    total: list.length,
    slots,
    slotsInUse,
    percent:
      slots > 0 ? Math.min(100, Math.floor((slotsInUse * 100) / slots)) : 0,
    waitingJobs,
  };
}

// Pending jobs in projects the user can push to, or every pending job for an admin.
export async function waitingJobs(userId: string, all: boolean) {
  if (all) {
    const [row] = await db
      .select({ n: count() })
      .from(jobs)
      .where(eq(jobs.state, "pending"));
    return row?.n ?? 0;
  }
  const pending = await db
    .select({ repoId: jobs.repoId })
    .from(jobs)
    .where(eq(jobs.state, "pending"));
  const allowed = await pushableRepoIds(userId, [
    ...new Set(pending.map((p) => p.repoId)),
  ]);
  return pending.filter((p) => allowed.has(p.repoId)).length;
}

// The owner or an admin may change a runner. For everyone else it does not exist.
export async function manageableRunner(viewer: Viewer, id: number) {
  if (!Number.isSafeInteger(id)) return null;
  const [row] = await db
    .select({ id: runners.id, ownerUserId: runners.ownerUserId })
    .from(runners)
    .where(eq(runners.id, id))
    .limit(1);
  if (!row) return null;
  return viewer.isAdmin || row.ownerUserId === viewer.id ? row : null;
}

// Changes which projects a runner builds. Only projects the viewer can push to are allowed, and only
// an admin can let a runner build every project on the instance.
export async function setRunnerProjects(
  viewer: Viewer,
  runnerId: number,
  scope: string,
  repoIds: number[],
) {
  if (scope === "instance" && !viewer.isAdmin)
    return fail(403, "Only an admin can let a runner build every project");
  if (scope !== "all" && scope !== "selected" && scope !== "instance")
    return fail(400, "scope must be all, selected or instance");
  const allowed = new Set((await pushableProjects(viewer)).map((p) => p.id));
  if (repoIds.some((id) => !allowed.has(id)))
    return fail(400, "You can only pick projects you can push to");
  await withTransaction(function* (tx) {
    yield* run(
      tx.update(runners).set({ scope }).where(eq(runners.id, runnerId)),
    );
    yield* run(
      tx.delete(runnerProjects).where(eq(runnerProjects.runnerId, runnerId)),
    );
    if (scope === "selected" && repoIds.length > 0)
      yield* run(
        tx
          .insert(runnerProjects)
          .values([...new Set(repoIds)].map((repoId) => ({ runnerId, repoId })))
          .onConflictDoNothing(),
      );
  });
  notifyRunners();
  return { ok: true as const };
}

export async function deleteRunner(id: number) {
  await db.delete(runners).where(eq(runners.id, id));
}

export interface AuthRunner {
  id: number;
  ownerUserId: string | null;
  scope: "all" | "selected" | "instance";
}

// Checks a runner token and records that the runner is alive and how many jobs it runs at once.
export async function runnerByToken(token: string, capacity: number) {
  if (!token.startsWith("pgr_")) return null;
  const [row] = await db
    .select({
      id: runners.id,
      ownerUserId: runners.ownerUserId,
      scope: runners.scope,
    })
    .from(runners)
    .where(eq(runners.tokenHash, hashSecret(token)))
    .limit(1);
  if (!row) return null;
  await db
    .update(runners)
    .set({
      lastSeenAt: new Date(),
      capacity: Math.min(Math.max(1, Math.floor(capacity) || 1), 64),
    })
    .where(eq(runners.id, row.id));
  return row;
}

// The pending jobs this runner may build, oldest first. An instance runner builds anything. Other
// runners build every project their owner owns, or the selected ones their owner can push to.
async function candidates(runner: AuthRunner) {
  const pending = await db
    .select({ id: jobs.id, repoId: jobs.repoId })
    .from(jobs)
    .where(eq(jobs.state, "pending"))
    .orderBy(asc(jobs.id))
    .limit(500);
  if (runner.scope === "instance") return pending;
  if (!runner.ownerUserId || pending.length === 0) return [];
  const repoIds = [...new Set(pending.map((p) => p.repoId))];
  if (runner.scope === "selected") {
    const allowed = await pushableRepoIds(runner.ownerUserId, repoIds);
    const picked = await db
      .select({ repoId: runnerProjects.repoId })
      .from(runnerProjects)
      .where(eq(runnerProjects.runnerId, runner.id));
    const set = new Set(picked.map((p) => p.repoId));
    return pending.filter((p) => allowed.has(p.repoId) && set.has(p.repoId));
  }
  const owned = await ownedRepoIds(runner.ownerUserId, repoIds);
  return pending.filter((p) => owned.has(p.repoId));
}

// Takes the first job it can. The update only succeeds while the job is still pending, so two
// runners never get the same job.
async function claim(runner: AuthRunner) {
  for (const candidate of await candidates(runner)) {
    const token = newSecret("pgj_");
    const now = new Date();
    const [taken] = await db
      .update(jobs)
      .set({
        state: "running",
        runnerId: runner.id,
        tokenHash: hashSecret(token),
        startedAt: now,
        lastLogAt: now,
      })
      .where(and(eq(jobs.id, candidate.id), eq(jobs.state, "pending")))
      .returning({ id: jobs.id });
    if (taken) return assignment(taken.id, token);
  }
  return null;
}

// A runner that went away while its request waited never ran the job, so it goes back to the queue.
async function release(jobId: number, pipelineId: number) {
  await db
    .update(jobs)
    .set({
      state: "pending",
      runnerId: null,
      tokenHash: null,
      startedAt: null,
      lastLogAt: null,
    })
    .where(and(eq(jobs.id, jobId), eq(jobs.state, "running")));
  await advance(pipelineId);
  notifyRunners();
}

function stringRecord(value: unknown) {
  const out: Record<string, string> = {};
  if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value))
      if (typeof v === "string") out[k] = v;
  return out;
}

async function assignment(id: number, token: string) {
  const [row] = await db
    .select({
      pipelineId: jobs.pipelineId,
      repoId: jobs.repoId,
      name: jobs.name,
      stage: jobs.stage,
      image: jobs.image,
      script: jobs.script,
      variables: jobs.variables,
      timeoutSeconds: jobs.timeoutSeconds,
      ref: pipelines.ref,
      sha: pipelines.sha,
    })
    .from(jobs)
    .innerJoin(pipelines, eq(pipelines.id, jobs.pipelineId))
    .where(eq(jobs.id, id))
    .limit(1);
  if (!row) throw new Error("The claimed job is missing.");
  const repo = await repoById(row.repoId);
  if (!repo) throw new Error("The repo of the claimed job is missing.");
  await advance(row.pipelineId);
  const fullName = `${repo.namespace}/${repo.name}`;
  const ref = refName(row.ref);
  const own = stringRecord(JSON.parse(row.variables));
  // The predefined variables follow GitLab's names, so existing scripts keep working.
  const ci: Record<string, string> = {
    CI: "true",
    PLAINGIT: "true",
    CI_JOB_ID: String(id),
    CI_JOB_NAME: row.name,
    CI_JOB_STAGE: row.stage,
    CI_JOB_URL: jobUrl(repo, id),
    CI_PIPELINE_ID: String(row.pipelineId),
    CI_PIPELINE_URL: pipelineUrl(repo, row.pipelineId),
    CI_COMMIT_SHA: row.sha,
    CI_COMMIT_SHORT_SHA: row.sha.slice(0, 8),
    CI_COMMIT_REF_NAME: ref,
    CI_PROJECT_PATH: fullName,
    CI_PROJECT_NAME: repo.name,
    CI_PROJECT_NAMESPACE: repo.namespace,
    CI_SERVER_URL: env.PLAINGIT_URL,
  };
  if (row.ref.startsWith("refs/tags/")) ci.CI_COMMIT_TAG = ref;
  else ci.CI_COMMIT_BRANCH = ref;
  const parsed: unknown = JSON.parse(row.script);
  const script = Array.isArray(parsed)
    ? parsed.filter((l): l is string => typeof l === "string")
    : [];
  return {
    id,
    token,
    pipelineId: row.pipelineId,
    name: row.name,
    stage: row.stage,
    image: row.image,
    script,
    variables: { ...own, ...ci },
    repo: { fullName, cloneUrl: `${env.PLAINGIT_URL}/${fullName}.git` },
    sha: row.sha,
    ref: row.ref,
    timeoutSeconds: row.timeoutSeconds,
  };
}

// Waits up to 25 seconds for a job this runner may build. Null when none came or the runner hung up.
// Waiting is a timer and a promise, so other requests keep running meanwhile.
export async function requestJob(runner: AuthRunner, signal: AbortSignal) {
  const deadline = Date.now() + pollWaitMs;
  for (;;) {
    const seen = currentGeneration();
    const job = await claim(runner);
    if (job) {
      if (!signal.aborted) return job;
      await release(job.id, job.pipelineId);
      return null;
    }
    const left = deadline - Date.now();
    if (signal.aborted || left <= 0) return null;
    // A job may have become pending while claim looked. Then look again at once.
    if (currentGeneration() === seen) await sleepUntilWoken(left, signal);
  }
}

// A job found by its job token. The token works only while its job runs.
export async function jobByToken(token: string) {
  if (!token.startsWith("pgj_")) return null;
  const [row] = await db
    .select({
      id: jobs.id,
      repoId: jobs.repoId,
      pipelineId: jobs.pipelineId,
      cancelRequested: jobs.cancelRequested,
      logSize: jobs.logSize,
    })
    .from(jobs)
    .where(
      and(eq(jobs.tokenHash, hashSecret(token)), eq(jobs.state, "running")),
    )
    .limit(1);
  return row ?? null;
}

export type RunningJob = NonNullable<Awaited<ReturnType<typeof jobByToken>>>;

// Adds output to the log. True means someone asked to cancel the job.
export async function appendLog(job: RunningJob, chunk: Uint8Array) {
  const [row] = await db
    .select({ logSize: jobs.logSize, cancelRequested: jobs.cancelRequested })
    .from(jobs)
    .where(eq(jobs.id, job.id))
    .limit(1);
  if (!row) return false;
  const keep =
    row.logSize + chunk.length <= maxLogBytes ? chunk : new Uint8Array();
  if (keep.length > 0) {
    await mkdir(join(resolve(env.PLAINGIT_DATA), "logs"), { recursive: true });
    await appendFile(logPath(job.id), keep);
  }
  await db
    .update(jobs)
    .set({
      logSize: sql`${jobs.logSize} + ${keep.length}`,
      lastLogAt: new Date(),
    })
    .where(eq(jobs.id, job.id));
  return row.cancelRequested;
}

// The log from a byte offset, so a reader can follow a running job. An offset past the end gives nothing.
export async function readLog(jobId: number, offset: number) {
  let data: Buffer;
  try {
    data = await readFile(logPath(jobId));
  } catch {
    return Buffer.alloc(0);
  }
  const from = offset < 0 || offset > data.length ? data.length : offset;
  return data.subarray(from);
}

const finishStates = ["success", "failed", "canceled"] as const;

export async function finishJob(
  job: RunningJob,
  state: string,
  exitCode: number,
) {
  const known = finishStates.find((s) => s === state);
  if (!known) return fail(400, "state must be success, failed or canceled");
  // Clearing the token hash ends the job token, its git read access included.
  await db
    .update(jobs)
    .set({ state: known, exitCode, finishedAt: new Date(), tokenHash: null })
    .where(and(eq(jobs.id, job.id), eq(jobs.state, "running")));
  await advance(job.pipelineId);
  return { ok: true as const };
}

// Fails jobs that ran past their timeout, or whose runner went quiet for 10 minutes.
export async function sweep() {
  const now = Date.now();
  const rows = await db
    .select({
      id: jobs.id,
      repoId: jobs.repoId,
      pipelineId: jobs.pipelineId,
      startedAt: jobs.startedAt,
      lastLogAt: jobs.lastLogAt,
      timeoutSeconds: jobs.timeoutSeconds,
      runnerSeen: runners.lastSeenAt,
    })
    .from(jobs)
    .leftJoin(runners, eq(runners.id, jobs.runnerId))
    .where(and(eq(jobs.state, "running"), lt(jobs.startedAt, new Date(now))));
  for (const j of rows) {
    const started = j.startedAt?.getTime() ?? now;
    const timedOut = started + (j.timeoutSeconds + 60) * 1000 < now;
    const quiet = (j.lastLogAt?.getTime() ?? started) < now - 600_000;
    const runnerGone = (j.runnerSeen?.getTime() ?? 0) < now - 120_000;
    if (!timedOut && !(quiet && runnerGone)) continue;
    const job = {
      id: j.id,
      repoId: j.repoId,
      pipelineId: j.pipelineId,
      cancelRequested: false,
      logSize: 0,
    };
    await appendLog(
      job,
      new TextEncoder().encode(
        "\nThe job timed out or its runner stopped responding.\n",
      ),
    );
    await finishJob(job, "failed", -1);
  }
}

// Sweeps every 30 seconds while the server runs.
export function startSweeping() {
  const timer = setInterval(() => {
    sweep().catch((error: unknown) => console.error("sweep jobs", error));
  }, 30_000);
  timer.unref();
}
