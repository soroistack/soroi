import { describe, expect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { commit, git, pushedRepo } from "../harness/git";
import { protocolRunner, type ProtocolRunner } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { sleep, waitFor } from "../harness/wait";

const server = useServer();

async function pipelinesOf(user: User, fullName: string) {
  return expectStatus(await user.api.get(`/api/v1/repos/${fullName}/pipelines`), 200) as any[];
}

async function pushFile(user: User, name: string, file: string) {
  const r = await pushedRepo(server, user, name, { ".plaingit-ci.yml": file });
  const list = await waitFor(async () => {
    const l = await pipelinesOf(user, r.repo.fullName);
    return l.length ? l : undefined;
  }, { what: "a pipeline" });
  return { ...r, pipeline: list[0] };
}

// drain takes every waiting job of the runner, so jobs can be checked by name.
async function drain(runner: ProtocolRunner) {
  const jobs = [];
  for (let job = await runner.request({ waitMs: 1500 }); job; job = await runner.request({ waitMs: 1500 })) {
    jobs.push(job);
    expectStatus(await runner.finish(job, "success"), 200);
  }
  return Object.fromEntries(jobs.map((j) => [j.name, j]));
}

describe("valid files", () => {
  test("images, variables and templates follow GitLab CI rules", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "file-1");
    const r = await pushFile(alice, "app", `image: alpine:3.22
variables:
  PORT: 8080
  NAME: app
default:
  image: node:22
.template:
  script: echo hidden
build:
  stage: build
  script: make
test:
  script: [go test ./..., go vet ./...]
  image: golang:1.25
  variables:
    NAME: overridden
`);
    expect(r.pipeline.jobs.map((j: any) => j.name).sort()).toEqual(["build", "test"]);
    const jobs = await drain(runner);
    expect(jobs.build.image).toBe("node:22");
    expect(jobs.build.script).toEqual(["make"]);
    expect(jobs.build.variables).toMatchObject({ PORT: "8080", NAME: "app" });
    // A job without a stage is in the test stage, after build.
    expect(jobs.test.stage).toBe("test");
    expect(jobs.test.image).toBe("golang:1.25");
    expect(jobs.test.script).toEqual(["go test ./...", "go vet ./..."]);
    expect(jobs.test.variables).toMatchObject({ PORT: "8080", NAME: "overridden" });
  });

  test("a job with no image anywhere gets an empty image", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "file-2");
    await pushFile(alice, "app", "build:\n  stage: build\n  script: echo\n");
    expect((await runner.next()).image).toBe("");
  });

  test("only: runs a job for the listed branches and tags", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "file-3");
    const r = await pushFile(alice, "app", `everywhere:
  stage: build
  script: echo
main-only:
  stage: build
  only: main
  script: echo
release:
  stage: build
  only: [release, v1.0]
  script: echo
`);
    expect(r.pipeline.jobs.map((j: any) => j.name).sort()).toEqual(["everywhere", "main-only"]);
    await drain(runner);

    await git(r.dir, "checkout", "-q", "-b", "release");
    await commit(r.dir, { "r.txt": "r\n" }, "release");
    await git(r.dir, "push", "-q", r.remote, "release");
    const onRelease = await waitFor(async () => (await pipelinesOf(alice, r.repo.fullName)).find((p) => p.ref === "refs/heads/release"), { what: "release pipeline" });
    expect(onRelease.jobs.map((j: any) => j.name).sort()).toEqual(["everywhere", "release"]);
    await drain(runner);

    await git(r.dir, "tag", "v1.0");
    await git(r.dir, "push", "-q", r.remote, "v1.0");
    const onTag = await waitFor(async () => (await pipelinesOf(alice, r.repo.fullName)).find((p) => p.ref === "refs/tags/v1.0"), { what: "tag pipeline" });
    expect(onTag.jobs.map((j: any) => j.name).sort()).toEqual(["everywhere", "release"]);
    const jobs = await drain(runner);
    expect(jobs.release.variables.CI_COMMIT_TAG).toBe("v1.0");
    expect(jobs.release.variables.CI_COMMIT_BRANCH).toBeUndefined();
    expect(jobs.release.ref).toBe("refs/tags/v1.0");
  });

  test("no pipeline starts when no job runs for the branch, or when there is no file", async () => {
    const alice = await server.newUser("alice");
    const r = await pushFile(alice, "app", "deploy:\n  stage: deploy\n  only: [production]\n  script: echo\nbuild:\n  stage: build\n  script: echo\n");
    await git(r.dir, "checkout", "-q", "-b", "docs");
    await commit(r.dir, { ".plaingit-ci.yml": "deploy:\n  stage: deploy\n  only: [production]\n  script: echo\n" }, "only deploy");
    await git(r.dir, "push", "-q", r.remote, "docs");
    const plain = await pushedRepo(server, alice, "plain");
    await sleep(500);
    expect((await pipelinesOf(alice, r.repo.fullName)).map((p) => p.ref)).toEqual(["refs/heads/main"]);
    expect(await pipelinesOf(alice, plain.repo.fullName)).toEqual([]);
  });
});

describe("broken files", () => {
  const cases: [string, string, string][] = [
    ["unknown stage", "test:\n  stage: nope\n  script: echo\n", "stage"],
    ["no script", "job:\n  stage: build\n", "script"],
    ["stage not in custom stages", "stages: [a]\njob:\n  script: x\n", "stages"],
    ["not a map", "just text\n", "map"],
    ["bad variable name", "variables:\n  1bad: x\njob:\n  script: x\n", "variable"],
    ["invalid YAML", "job: [unclosed\n", "YAML"],
  ];
  for (const [what, file, mention] of cases) {
    test(`${what}: a failed pipeline shows the error`, async () => {
      const alice = await server.newUser("alice");
      const r = await pushFile(alice, "broken", file);
      expect(r.pipeline.state).toBe("failed");
      expect(r.pipeline.error).toContain(mention);
      expect(r.pipeline.jobs).toEqual([]);
      const statuses = expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/statuses/${r.sha}`), 200);
      expect(statuses.state).toBe("failure");
    });
  }
});
