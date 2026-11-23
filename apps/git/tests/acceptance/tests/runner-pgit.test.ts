import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { pushedRepo, workDir } from "../harness/git";
import { pgit, startPgit } from "../harness/pgit";
import { registrationToken } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();

let alice: User;
let runner: ReturnType<typeof startPgit>;

// One real pgit runner with the shell executor builds every pipeline in this file.
beforeAll(async () => {
  alice = await server.newUser("alice");
  const home = workDir(server, "runner-home");
  const config = join(home, "runner.toml");
  const reg = await pgit(home, ["runner", "register", "--url", server.url, "--token", await registrationToken(alice),
    "--name", "shell-1", "--executor", "shell", "--labels", "shell,test", "--config", config]);
  expect(reg.code, reg.stdout + reg.stderr).toBe(0);
  runner = startPgit(home, ["runner", "run", "--config", config, "--concurrency", "2"]);
});

afterAll(async () => {
  await runner?.stop();
});

async function finished(fullName: string, sha: string) {
  return waitFor(async () => {
    const p = (await alice.api.get(`/api/v1/repos/${fullName}/pipelines`)).json?.find((x: any) => x.sha === sha);
    return p && ["success", "failed", "canceled"].includes(p.state) ? p : undefined;
  }, { timeout: 45_000, interval: 300, what: `the pipeline to finish; runner output:\n${runner.out.text}` });
}

async function logOf(fullName: string, jobId: number) {
  return (await alice.api.get(`/api/v1/repos/${fullName}/jobs/${jobId}/log`)).text;
}

describe("pgit runner with the shell executor", () => {
  test("a wrong registration token fails to register", async () => {
    const home = workDir(server, "runner-bad");
    const res = await pgit(home, ["runner", "register", "--url", server.url, "--token", "pgrt_wrong", "--executor", "shell", "--config", join(home, "r.toml")]);
    expect(res.code).not.toBe(0);
  });

  test("runs a pipeline end to end: checkout, variables, stages and logs", async () => {
    const r = await pushedRepo(server, alice, "e2e", {
      "README.md": "# hello from the repo\n",
      ".plaingit-ci.yml": `stages: [build, test]
variables:
  GREETING: hello
build:
  stage: build
  script:
    - echo "$GREETING from $CI_PROJECT_PATH at $CI_COMMIT_SHORT_SHA"
    - cat README.md
test:
  stage: test
  variables:
    WHO: tester
  script:
    - test "$CI" = true
    - echo "who=$WHO branch=$CI_COMMIT_BRANCH"
`,
    });
    const p = await finished(r.repo.fullName, r.sha);
    expect(p.state).toBe("success");
    expect(p.jobs.map((j: any) => [j.name, j.state])).toEqual([["build", "success"], ["test", "success"]]);

    const build = await logOf(r.repo.fullName, p.jobs[0].id);
    expect(build).toContain(`$ echo "$GREETING from $CI_PROJECT_PATH at $CI_COMMIT_SHORT_SHA"`);
    expect(build).toContain(`hello from ${r.repo.fullName} at ${r.sha.slice(0, 8)}`);
    expect(build).toContain("# hello from the repo");
    expect(build).not.toContain("pgj_");
    expect(await logOf(r.repo.fullName, p.jobs[1].id)).toContain("who=tester branch=main");

    const statuses = expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/statuses/${r.sha}`), 200);
    expect(statuses.state).toBe("success");
  });

  test("a failing line fails the job and skips the next stage", async () => {
    const r = await pushedRepo(server, alice, "fails", {
      ".plaingit-ci.yml": "build:\n  stage: build\n  script:\n    - echo before\n    - exit 3\n    - echo never\ndeploy:\n  stage: deploy\n  script: echo deploy\n",
    });
    const p = await finished(r.repo.fullName, r.sha);
    expect(p.state).toBe("failed");
    expect(p.jobs.map((j: any) => j.state)).toEqual(["failed", "skipped"]);
    const log = await logOf(r.repo.fullName, p.jobs[0].id);
    expect(log).toContain("before");
    expect(log).not.toContain("\nnever");
  });

  test("a canceled job stops", async () => {
    const r = await pushedRepo(server, alice, "slow", { ".plaingit-ci.yml": "slow:\n  stage: build\n  script:\n    - echo started\n    - sleep 60\n" });
    const base = `/api/v1/repos/${r.repo.fullName}`;
    const running = await waitFor(async () => {
      const p = (await alice.api.get(`${base}/pipelines`)).json?.[0];
      return p?.jobs[0]?.state === "running" && (await logOf(r.repo.fullName, p.jobs[0].id)).includes("started") ? p : undefined;
    }, { timeout: 30_000, what: "the slow job to start" });
    expectStatus(await alice.api.post(`${base}/pipelines/${running.id}/cancel`, {}), 200);
    const p = await finished(r.repo.fullName, r.sha);
    expect(p.state).toBe("canceled");
    expect(p.jobs[0].state).toBe("canceled");
  });

  // The docker executor needs Docker and pulls images, which the suite does not assume.
  test.skip("the docker executor runs each job in its image", () => {});
});
