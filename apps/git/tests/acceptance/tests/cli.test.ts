import { describe, expect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { commit, git, pushedRepo, workDir } from "../harness/git";
import { pgit, startPgit } from "../harness/pgit";
import { protocolRunner } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { sleep, waitFor } from "../harness/wait";

const server = useServer();

// loggedIn makes a pgit home with a saved login for the user.
async function loggedIn(user: User) {
  const home = workDir(server, "pgit-home");
  const res = await pgit(home, ["login", "--url", server.url, "--token", user.token]);
  expect(res.code, res.stderr).toBe(0);
  expect(res.stdout).toContain(user.username);
  return home;
}

describe("pgit login", () => {
  test("a good token logs in, from the flag or from stdin; a wrong token is refused", async () => {
    const alice = await server.newUser("alice");
    const home = workDir(server, "pgit-home");
    const bad = await pgit(home, ["login", "--url", server.url, "--token", "pgt_wrong"]);
    expect(bad.code).not.toBe(0);
    expect((await pgit(home, ["repo", "list"])).code).not.toBe(0);

    const viaStdin = await pgit(home, ["login", "--url", server.url], { stdin: alice.token + "\n" });
    expect(viaStdin.code, viaStdin.stderr).toBe(0);
    expect(viaStdin.stdout).toContain(alice.username);
    expect((await pgit(home, ["repo", "list"])).code).toBe(0);
    expect((await pgit(home, ["logout"])).code).toBe(0);
    expect((await pgit(home, ["repo", "list"])).code).not.toBe(0);
  });
});

describe("pgit commands", () => {
  test("repo list and create", async () => {
    const alice = await server.newUser("alice");
    const home = await loggedIn(alice);
    await pushedRepo(server, alice, "listed");
    const list = await pgit(home, ["repo", "list"]);
    expect(list.code, list.stderr).toBe(0);
    expect(list.stdout).toContain(`${alice.username}/listed`);
    const json = JSON.parse((await pgit(home, ["repo", "list", "--json"])).stdout);
    expect(json.map((r: any) => r.fullName)).toContain(`${alice.username}/listed`);

    const made = await pgit(home, ["repo", "create", "from-cli", "--public", "--description", "Made by pgit"]);
    expect(made.code, made.stderr).toBe(0);
    const repo = expectStatus(await alice.api.get(`/api/v1/repos/${alice.username}/from-cli`), 200);
    expect(repo).toMatchObject({ isPrivate: false, description: "Made by pgit" });
  });

  test("merge requests from the repo folder or with -R", async () => {
    const alice = await server.newUser("alice");
    const home = await loggedIn(alice);
    const r = await pushedRepo(server, alice, "mrs");
    await git(r.dir, "remote", "add", "origin", r.repo.cloneHttp);
    await git(r.dir, "checkout", "-q", "-b", "feature");
    await commit(r.dir, { "f.txt": "f\n" }, "feature");
    await git(r.dir, "push", "-q", r.remote, "feature");

    const created = await pgit(home, ["mr", "create", "--title", "From the CLI"], { cwd: r.dir });
    expect(created.code, created.stderr).toBe(0);
    const mr = expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/merge_requests/1`), 200);
    expect(mr).toMatchObject({ title: "From the CLI", sourceBranch: "feature", targetBranch: "main" });

    const list = await pgit(home, ["mr", "list", "-R", r.repo.fullName]);
    expect(list.code, list.stderr).toBe(0);
    expect(list.stdout).toContain("From the CLI");
    expect((await pgit(home, ["mr", "comment", "1", "Nice", "-R", r.repo.fullName])).code).toBe(0);
    expect((await pgit(home, ["mr", "view", "1", "-R", r.repo.fullName])).stdout).toContain("Nice");
    const merged = await pgit(home, ["mr", "merge", "1"], { cwd: r.dir });
    expect(merged.code, merged.stderr).toBe(0);
    expect(expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/merge_requests/1`), 200).state).toBe("merged");
    expect((await pgit(home, ["mr", "list", "--state", "merged", "-R", r.repo.fullName])).stdout).toContain("From the CLI");
  });

  test("pipeline list and run, job log and job log --follow", async () => {
    const alice = await server.newUser("alice");
    const home = await loggedIn(alice);
    const runner = await protocolRunner(server, alice, "cli-1");
    const r = await pushedRepo(server, alice, "ci", { ".plaingit-ci.yml": "test:\n  stage: test\n  script: echo hi\n" });
    const first = await waitFor(async () => (await alice.api.get(`/api/v1/repos/${r.repo.fullName}/pipelines`)).json?.[0], { what: "a pipeline" });

    const list = await pgit(home, ["pipeline", "list", "-R", r.repo.fullName]);
    expect(list.code, list.stderr).toBe(0);
    expect(list.stdout).toContain(String(first.id));
    const view = await pgit(home, ["pipeline", "view", String(first.id), "-R", r.repo.fullName]);
    expect(view.stdout).toContain("test");

    const job = await runner.next();
    expectStatus(await runner.log(job, "$ echo hi\n"), 200);
    const follow = startPgit(home, ["job", "log", String(job.id), "--follow", "-R", r.repo.fullName]);
    await waitFor(() => follow.out.text.includes("$ echo hi"), { what: "the first log line" });
    await sleep(500);
    expectStatus(await runner.log(job, "hi\n"), 200);
    expectStatus(await runner.finish(job, "success"), 200);
    expect(await Promise.race([follow.exited, sleep(15_000).then(() => "timeout")])).toBe(0);
    expect(follow.out.text).toContain("$ echo hi\nhi\n");
    expect(follow.out.text).toContain("success");

    const once = await pgit(home, ["job", "log", String(job.id), "-R", r.repo.fullName]);
    expect(once.stdout).toContain("$ echo hi\nhi\n");

    const run = await pgit(home, ["pipeline", "run", "--ref", "main", "-R", r.repo.fullName]);
    expect(run.code, run.stderr).toBe(0);
    expect((expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/pipelines`), 200) as any[]).length).toBe(2);
  });

  test("workspace list and create", async () => {
    const alice = await server.newUser("alice");
    const home = await loggedIn(alice);
    const made = await pgit(home, ["workspace", "create", "cli-team", "--name", "CLI Team"]);
    expect(made.code, made.stderr).toBe(0);
    const list = await pgit(home, ["ws", "list"]);
    expect(list.stdout).toContain("cli-team");
    expect(list.stdout).toContain(alice.username);
  });
});
