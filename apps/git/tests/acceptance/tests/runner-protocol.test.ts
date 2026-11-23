import { describe, expect, test } from "vitest";
import { client, expectError, expectStatus } from "../harness/api";
import { authUrl, commit, git, pushedRepo, tryGit, workDir } from "../harness/git";
import { protocolRunner, register, registrationToken } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();

const ciFile = `stages: [build, test, deploy]
variables:
  GREETING: hello
build:
  stage: build
  image: alpine:3.22
  script: echo build
test:
  stage: test
  script:
    - echo test
    - echo more
lint:
  stage: test
  script: [echo lint]
release-only:
  stage: test
  only: [release]
  script: echo never on main
deploy:
  stage: deploy
  script: echo deploy
`

async function pushCI(user: User, name: string, file = ciFile) {
  const r = await pushedRepo(server, user, name, { ".plaingit-ci.yml": file, "README.md": "# ci\n" });
  const pipelines = await waitFor(async () => {
    const list = (await user.api.get(`/api/v1/repos/${r.repo.fullName}/pipelines`)).json;
    return list?.length ? list : undefined;
  }, { what: "a pipeline after the push" });
  return { ...r, pipeline: pipelines[0], base: `/api/v1/repos/${r.repo.fullName}` };
}

describe("register", () => {
  test("a wrong registration token gives 401, a good one 201 with a runner token", async () => {
    const alice = await server.newUser("alice");
    expectError(await register(server, "pgrt_wrong", "x"), 401);
    expectError(await register(server, "", "x"), 401);
    const token = await registrationToken(alice);
    expectError(await register(server, token, ""), 400);
    const out = expectStatus(await register(server, token, "build-1"), 201);
    expect(typeof out.id).toBe("number");
    expect(out.token).toMatch(/^pgr_/);
    // The registration token is personal and stays the same until it is reset.
    expect(await registrationToken(alice)).toBe(token);
    expect(await registrationToken(await server.newUser("bob"))).not.toBe(token);
  });

  test("a job request with a wrong runner token gives 401", async () => {
    expectError(await client(server.url, "pgr_wrong").post("/api/v1/runner/jobs/request", {}), 401);
    expectError(await server.anon.post("/api/v1/runner/jobs/request", {}), 401);
    // A user token is not a runner token.
    const alice = await server.newUser("alice");
    expect((await alice.api.post("/api/v1/runner/jobs/request", {})).status).toBe(401);
  });
});

describe("a pipeline run", () => {
  test("stages run in order, jobs carry the CI variables, and a failure skips later stages", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "proto-1");
    const r = await pushCI(alice, "app");
    expect(r.pipeline.state).toBe("pending");
    // The release-only job does not run on main.
    expect(r.pipeline.jobs.map((j: any) => [j.name, j.stage, j.state])).toEqual([
      ["build", "build", "pending"],
      ["test", "test", "created"],
      ["lint", "test", "created"],
      ["deploy", "deploy", "created"],
    ]);

    const build = await runner.next();
    expect(build).toMatchObject({
      name: "build",
      stage: "build",
      image: "alpine:3.22",
      script: ["echo build"],
      sha: r.sha,
      ref: "refs/heads/main",
      pipelineId: r.pipeline.id,
      repo: { fullName: r.repo.fullName, cloneUrl: `${server.url}/${r.repo.fullName}.git` },
    });
    expect(build.token).toMatch(/^pgj_/);
    expect(build.timeoutSeconds).toBeGreaterThan(0);
    expect(build.variables).toMatchObject({
      GREETING: "hello",
      CI: "true",
      CI_COMMIT_SHA: r.sha,
      CI_COMMIT_SHORT_SHA: r.sha.slice(0, 8),
      CI_COMMIT_BRANCH: "main",
      CI_COMMIT_REF_NAME: "main",
      CI_PROJECT_PATH: r.repo.fullName,
      CI_PROJECT_NAME: "app",
      CI_PROJECT_NAMESPACE: alice.username,
      CI_JOB_ID: String(build.id),
      CI_JOB_NAME: "build",
      CI_JOB_STAGE: "build",
      CI_PIPELINE_ID: String(r.pipeline.id),
      CI_SERVER_URL: server.url,
    });
    expect(build.variables.CI_COMMIT_TAG).toBeUndefined();

    // The test stage waits for build.
    await runner.none();
    const running = expectStatus(await alice.api.get(`${r.base}/pipelines/${r.pipeline.id}`), 200);
    expect(running.state).toBe("running");
    expect(running.jobs[0].state).toBe("running");

    expect(expectStatus(await runner.log(build, "$ echo build\nbuild\n"), 200)).toEqual({ cancel: false });
    expectStatus(await runner.finish(build, "success"), 200);
    // A finished job's token is dead.
    expectError(await runner.log(build, "late"), 401);
    expectError(await runner.finish(build, "success"), 401);

    const a = await runner.next();
    const b = await runner.next();
    expect([a.name, b.name].sort()).toEqual(["lint", "test"]);
    const test = a.name === "test" ? a : b;
    const lint = a.name === "test" ? b : a;
    expect(test.script).toEqual(["echo test", "echo more"]);
    // A job token only works for its own job.
    expectError(await client(server.url, test.token).post(`/api/v1/runner/jobs/${lint.id}/log`, "x", { contentType: "text/plain" }), 401);
    expectError(await runner.finish(test, "exploded"), 400);

    expectStatus(await runner.finish(lint, "success"), 200);
    expectStatus(await runner.log(test, "boom\n"), 200);
    expectStatus(await runner.finish(test, "failed", 2), 200);

    const done = expectStatus(await alice.api.get(`${r.base}/pipelines/${r.pipeline.id}`), 200);
    expect(done.state).toBe("failed");
    expect(typeof done.finishedAt).toBe("number");
    expect(Object.fromEntries(done.jobs.map((j: any) => [j.name, j.state]))).toEqual({
      build: "success", test: "failed", lint: "success", deploy: "skipped",
    });
    // The skipped deploy job is never handed out.
    await runner.none();

    // Every job shows as a ci/<job> check on the commit.
    const statuses = expectStatus(await alice.api.get(`${r.base}/statuses/${r.sha}`), 200);
    expect(statuses.state).toBe("failure");
    const byContext = Object.fromEntries(statuses.statuses.map((s: any) => [s.context, s.state]));
    expect(byContext).toMatchObject({ "ci/build": "success", "ci/test": "failure", "ci/lint": "success" });
    expect(byContext["ci/deploy"]).toBeDefined();
  });

  test("the job token clones the repo read-only and dies when the job ends", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "proto-2");
    const r = await pushCI(alice, "clone-me", "only:\n  stage: build\n  script: echo\n");
    const job = await runner.next();
    const url = authUrl(server, "ci-job", job.token, r.repo.fullName);

    const clone = workDir(server, "job-clone");
    await git(clone, "clone", "-q", url, ".");
    expect(await git(clone, "rev-parse", "HEAD")).toBe(r.sha);
    // The runner protocol fetches the exact commit with --depth 1.
    const shallow = workDir(server, "job-fetch");
    await git(shallow, "init", "-q");
    await git(shallow, "fetch", "-q", "--depth", "1", url, job.sha);

    await commit(clone, { "x.txt": "x\n" }, "x");
    const push = await tryGit(clone, ["push", url, "HEAD:main"]);
    expect(push.code, push.output).not.toBe(0);

    // The token reads only the job's own repo.
    const other = await pushedRepo(server, alice, "other");
    const elsewhere = await tryGit(workDir(server), ["clone", "-q", authUrl(server, "ci-job", job.token, other.repo.fullName), "x"]);
    expect(elsewhere.code, elsewhere.output).not.toBe(0);

    expectStatus(await runner.finish(job, "success"), 200);
    const after = await tryGit(workDir(server), ["clone", "-q", url, "x"]);
    expect(after.code, after.output).not.toBe(0);
  });

  test("cancel stops waiting jobs and flags running ones", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "proto-3");
    const r = await pushCI(alice, "cancel-me", "a:\n  stage: build\n  script: echo a\nb:\n  stage: test\n  script: echo b\n");
    const job = await runner.next();
    expectStatus(await alice.api.post(`${r.base}/pipelines/${r.pipeline.id}/cancel`, {}), 200);

    expect(expectStatus(await runner.log(job, "still going\n"), 200)).toEqual({ cancel: true });
    expectStatus(await runner.finish(job, "canceled"), 200);
    const p = expectStatus(await alice.api.get(`${r.base}/pipelines/${r.pipeline.id}`), 200);
    expect(p.state).toBe("canceled");
    expect(p.jobs.map((j: any) => j.state)).toEqual(["canceled", "canceled"]);
    await runner.none();
  });
});

describe("long poll", () => {
  test("a job pushed while a runner waits is handed out at once", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "proto-4");
    const repo = await pushedRepo(server, alice, "later");
    const waiting = runner.request({ waitMs: 20_000 });
    await new Promise((res) => setTimeout(res, 500));
    const started = Date.now();
    await git(repo.dir, "checkout", "-q", "-b", "ci");
    await commit(repo.dir, { ".plaingit-ci.yml": "go:\n  stage: build\n  script: echo go\n" }, "add ci");
    await git(repo.dir, "push", "-q", repo.remote, "ci");
    const job = await waiting;
    expect(job?.name).toBe("go");
    expect(Date.now() - started).toBeLessThan(5_000);
    expectStatus(await runner.finish(job!, "success"), 200);
  });
});

describe("timeouts", () => {
  // timeoutSeconds is 3600 and cannot be set in the pipeline file, and a silent runner counts as gone after
  // 10 minutes. Both are too slow for this suite.
  test.skip("a job past timeoutSeconds, or whose runner stopped talking, fails", () => {});
});
