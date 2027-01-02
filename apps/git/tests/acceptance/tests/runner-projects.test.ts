import { describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, git, pushedRepo } from "../harness/git";
import { protocolRunner } from "../harness/runner";
import { useServer, type User } from "../harness/server";

const server = useServer();

const oneJob = "only:\n  stage: build\n  script: echo\n";

function pushCI(user: User, name: string, namespace?: string) {
  return pushedRepo(server, user, name, { ".plaingit-ci.yml": oneJob }, { namespace });
}

describe("runner scopes", () => {
  test("a runner builds its owner's repos, and a write collaboration only once it is picked", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const reader = await server.newUser("reader");
    const bobRunner = await protocolRunner(server, bob, "bob-1");
    const readerRunner = await protocolRunner(server, reader, "reader-1");

    const shared = await pushedRepo(server, alice, "shared");
    expectStatus(await alice.api.put(`/api/v1/repos/${shared.repo.fullName}/collaborators`, { username: bob.username, role: "write" }), 200);
    expectStatus(await alice.api.put(`/api/v1/repos/${shared.repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);
    await pushCI(alice, "private-to-alice");
    await readerRunner.none();
    await bobRunner.none();

    // A push to the shared repo makes a job that bob may pick, but reader may not.
    await commit(shared.dir, { ".plaingit-ci.yml": oneJob }, "ci");
    await git(shared.dir, "push", "-q", shared.remote, "main");
    await readerRunner.none();
    await bobRunner.none();
    expectStatus(await bob.api.put(`/api/v1/runners/${bobRunner.id}/projects`, { scope: "selected", repos: [shared.repo.fullName] }), 200);
    const job = await bobRunner.next();
    expect(job.repo.fullName).toBe(shared.repo.fullName);
    expectStatus(await bobRunner.finish(job, "success"), 200);

    // "all" includes repos made after the runner registered.
    expectStatus(await bob.api.put(`/api/v1/runners/${bobRunner.id}/projects`, { scope: "all" }), 200);
    await pushCI(bob, "made-later");
    expect((await bobRunner.next()).repo.fullName).toBe(`${bob.username}/made-later`);
  });

  test("selected limits a runner to the picked projects, and only the owner or an admin changes it", async () => {
    const carol = await server.newUser("carol");
    const bob = await server.newUser("bob");
    const alice = await server.newUser("alice");
    expectStatus(await carol.api.post("/api/v1/workspaces", { slug: "team-scope", name: "Team" }), 200);
    const runner = await protocolRunner(server, carol, "carol-1");
    await pushedRepo(server, alice, "not-carols");

    const path = `/api/v1/runners/${runner.id}/projects`;
    await pushCI(carol, "svc", "team-scope");
    expectStatus(await carol.api.put(path, { scope: "selected", repos: ["team-scope/svc"] }), 200);
    expectError(await carol.api.put(path, { scope: "selected", repos: [`${alice.username}/not-carols`] }), 400);
    expectError(await carol.api.put(path, { scope: "instance" }), 403);
    expectError(await carol.api.put(path, { scope: "everything" }), 400);
    expectError(await bob.api.put(path, { scope: "all" }), 404);
    expectError(await server.anon.put(path, { scope: "all" }), 401);

    await pushCI(carol, "one");
    const job = await runner.next();
    expect(job.repo.fullName).toBe("team-scope/svc");
    expectStatus(await runner.finish(job, "success"), 200);
    await runner.none();

    // Back to all: carol/one waits and is taken now.
    expectStatus(await carol.api.put(path, { scope: "all", repos: [] }), 200);
    expect((await runner.next()).repo.fullName).toBe(`${carol.username}/one`);
  });

  test("an admin can let a runner build every project on the instance", async () => {
    const dave = await server.newUser("dave");
    await pushCI(dave, "daves");
    const runner = await protocolRunner(server, server.admin, "admin-1");
    // As "all", the admin's runner builds only what the admin can push to.
    await runner.none();
    expectStatus(await server.admin.api.put(`/api/v1/runners/${runner.id}/projects`, { scope: "instance" }), 200);
    const seen = new Set<string>();
    for (let job = await runner.request({ waitMs: 1500 }); job; job = await runner.request({ waitMs: 1500 })) {
      seen.add(job.repo.fullName);
      expectStatus(await runner.finish(job, "success"), 200);
    }
    expect(seen.has(`${dave.username}/daves`)).toBe(true);
  });
});
