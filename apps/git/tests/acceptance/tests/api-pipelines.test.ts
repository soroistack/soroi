import { describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, git, pushedRepo } from "../harness/git";
import { protocolRunner } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();

const twoStages = "build:\n  stage: build\n  script: echo build\ntest:\n  stage: test\n  script: echo test\n";

async function ciRepo(user: User, name: string, opts: { isPrivate?: boolean } = {}) {
  const r = await pushedRepo(server, user, name, { ".plaingit-ci.yml": twoStages }, opts);
  const base = `/api/v1/repos/${r.repo.fullName}`;
  const list = await waitFor(async () => {
    const l = (await user.api.get(`${base}/pipelines`)).json;
    return l?.length ? l : undefined;
  }, { what: "the first pipeline" });
  return { ...r, base, first: list[0] };
}

describe("pipelines", () => {
  test("a push starts a pipeline, listed newest first and filtered by ref", async () => {
    const alice = await server.newUser("alice");
    const r = await ciRepo(alice, "app");
    expect(r.first).toMatchObject({
      ref: "refs/heads/main",
      sha: r.sha,
      state: "pending",
      webUrl: `${server.url}/${r.repo.fullName}/pipelines/${r.first.id}`,
      finishedAt: null,
    });
    expect(typeof r.first.createdAt).toBe("number");
    expect(r.first.jobs.map((j: any) => ({ name: j.name, stage: j.stage, state: j.state }))).toEqual([
      { name: "build", stage: "build", state: "pending" },
      { name: "test", stage: "test", state: "created" },
    ]);

    await git(r.dir, "checkout", "-q", "-b", "dev");
    const devSha = await commit(r.dir, { "dev.txt": "d\n" }, "dev");
    await git(r.dir, "push", "-q", r.remote, "dev");
    await waitFor(async () => (await alice.api.get(`${r.base}/pipelines`)).json?.length === 2, { what: "the dev pipeline" });

    const all = expectStatus(await alice.api.get(`${r.base}/pipelines`), 200);
    expect(all.map((p: any) => p.sha)).toEqual([devSha, r.sha]);
    expect(expectStatus(await alice.api.get(`${r.base}/pipelines?ref=dev`), 200).map((p: any) => p.sha)).toEqual([devSha]);
    expect(expectStatus(await alice.api.get(`${r.base}/pipelines?ref=refs/heads/main`), 200).map((p: any) => p.sha)).toEqual([r.sha]);
    expect(expectStatus(await alice.api.get(`${r.base}/pipelines?ref=nope`), 200)).toEqual([]);
  });

  test("run starts the pipeline of a branch now; it needs write access and a pipeline file", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const r = await ciRepo(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);

    const run = expectStatus(await alice.api.post(`${r.base}/pipelines`, { ref: "main" }), 200);
    expect(run.id).not.toBe(r.first.id);
    expect(run).toMatchObject({ ref: "refs/heads/main", sha: r.sha, state: "pending" });
    // The ref defaults to the default branch.
    expect(expectStatus(await alice.api.post(`${r.base}/pipelines`, {}), 200).sha).toBe(r.sha);

    expectError(await alice.api.post(`${r.base}/pipelines`, { ref: "no-such-branch" }), 400);
    expectError(await reader.api.post(`${r.base}/pipelines`, { ref: "main" }), 403);
    expectError(await server.anon.post(`${r.base}/pipelines`, { ref: "main" }), 401);

    const plain = await pushedRepo(server, alice, "no-ci");
    expectError(await alice.api.post(`/api/v1/repos/${plain.repo.fullName}/pipelines`, { ref: "main" }), 400);
  });

  test("get, cancel and retry", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const r = await ciRepo(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);

    const got = expectStatus(await reader.api.get(`${r.base}/pipelines/${r.first.id}`), 200);
    expect(got.id).toBe(r.first.id);
    expectError(await alice.api.get(`${r.base}/pipelines/999999`), 404);

    expectError(await reader.api.post(`${r.base}/pipelines/${r.first.id}/cancel`, {}), 403);
    const canceled = expectStatus(await alice.api.post(`${r.base}/pipelines/${r.first.id}/cancel`, {}), 200);
    expect(canceled.state).toBe("canceled");
    expect(canceled.jobs.map((j: any) => j.state)).toEqual(["canceled", "canceled"]);

    expectError(await reader.api.post(`${r.base}/pipelines/${r.first.id}/retry`, {}), 403);
    const retried = expectStatus(await alice.api.post(`${r.base}/pipelines/${r.first.id}/retry`, {}), 200);
    expect(retried.id).not.toBe(r.first.id);
    expect(retried).toMatchObject({ sha: r.sha, ref: r.first.ref, state: "pending" });
    expect((expectStatus(await alice.api.get(`${r.base}/pipelines`), 200) as any[])[0].id).toBe(retried.id);
  });

  test("a private repo's pipelines are hidden from strangers", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const r = await ciRepo(alice, "app");
    expectError(await bob.api.get(`${r.base}/pipelines`), 404);
    expectError(await bob.api.get(`${r.base}/pipelines/${r.first.id}`), 404);
    expectError(await bob.api.post(`${r.base}/pipelines/${r.first.id}/cancel`, {}), 404);
  });
});

describe("job logs", () => {
  test("the log reads from a byte offset and X-Job-State follows the job", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const runner = await protocolRunner(server, alice, "logs-1");
    const r = await ciRepo(alice, "app");
    const job = await runner.next();
    const logPath = `${r.base}/jobs/${job.id}/log`;

    const empty = await alice.api.get(logPath);
    expect(empty.status).toBe(200);
    expect(empty.text).toBe("");
    expect(empty.headers.get("x-job-state")).toBe("running");
    expect(empty.headers.get("content-type")).toContain("text/plain");

    expectStatus(await runner.log(job, "$ echo build\n"), 200);
    expectStatus(await runner.log(job, "build\n"), 200);
    const full = await alice.api.get(logPath);
    expect(full.text).toBe("$ echo build\nbuild\n");
    const tail = await alice.api.get(`${logPath}?offset=13`);
    expect(tail.text).toBe("build\n");
    expect(tail.headers.get("x-job-state")).toBe("running");
    // An offset past the end returns nothing, so a follower just waits.
    expect((await alice.api.get(`${logPath}?offset=999`)).text).toBe("");

    expectStatus(await runner.finish(job, "success"), 200);
    const after = await alice.api.get(`${logPath}?offset=0`);
    expect(after.headers.get("x-job-state")).toBe("success");
    expect(after.text).toBe("$ echo build\nbuild\n");

    expect((await bob.api.get(logPath)).status).toBe(404);
    expect((await server.anon.get(logPath)).status).toBe(404);
    expect((await alice.api.get(`${r.base}/jobs/999999/log`)).status).toBe(404);
  });

  test("a public repo's job log is readable without login", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "logs-2");
    const r = await ciRepo(alice, "open-app", { isPrivate: false });
    const job = await runner.next();
    expectStatus(await runner.log(job, "hello\n"), 200);
    const res = await server.anon.get(`${r.base}/jobs/${job.id}/log`);
    expect(res.status).toBe(200);
    expect(res.text).toBe("hello\n");
    expectStatus(await runner.finish(job, "success"), 200);
  });
});
