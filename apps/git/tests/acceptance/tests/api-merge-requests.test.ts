import { describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();

// setup makes a repo with main and a feature branch that adds one line to README.md.
async function setup(owner: User, name: string) {
  const r = await pushedRepo(server, owner, name, { "README.md": "# app\n" });
  await git(r.dir, "checkout", "-q", "-b", "feature");
  const head = await commit(r.dir, { "README.md": "# app\nmore\n" }, "add a line");
  await git(r.dir, "push", "-q", r.remote, "feature");
  await git(r.dir, "checkout", "-q", "main");
  return { ...r, head, base: `/api/v1/repos/${r.repo.fullName}/merge_requests` };
}

async function fetchMain(dir: string, remote: string) {
  await git(dir, "fetch", "-q", "--prune", remote, "+refs/heads/*:refs/remotes/o/*");
}

describe("create, list and get", () => {
  test("create returns the merge request object", async () => {
    const alice = await server.newUser("alice");
    const { base, head, repo } = await setup(alice, "app");
    const mr = expectStatus(await alice.api.post(base, { title: "Add a line", description: "Why", sourceBranch: "feature" }), 200);
    expect(mr).toMatchObject({
      number: 1,
      title: "Add a line",
      description: "Why",
      state: "open",
      sourceBranch: "feature",
      targetBranch: "main",
      author: alice.username,
      headSha: head,
      webUrl: `${server.url}/${repo.fullName}/merge_requests/1`,
      checkState: "",
      mergeable: "ok",
    });
    expect(typeof mr.createdAt).toBe("number");
    expect(typeof mr.updatedAt).toBe("number");

    const got = expectStatus(await alice.api.get(`${base}/1`), 200);
    expect(got).toMatchObject({ number: 1, state: "open", mergeable: "ok", comments: [] });
  });

  test("create refuses duplicates, missing branches, empty titles and users without write access", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const { base, repo } = await setup(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);

    expectStatus(await alice.api.post(base, { title: "One", sourceBranch: "feature", targetBranch: "main" }), 200);
    expectError(await alice.api.post(base, { title: "Again", sourceBranch: "feature", targetBranch: "main" }), 409);
    expectError(await alice.api.post(base, { title: "Gone", sourceBranch: "no-such-branch" }), 400);
    expectError(await alice.api.post(base, { title: "Same", sourceBranch: "main", targetBranch: "main" }), 400);
    expectError(await alice.api.post(base, { title: " ", sourceBranch: "feature" }), 400);
    expectError(await reader.api.post(base, { title: "Reader", sourceBranch: "feature" }), 403);
    expectError(await server.anon.post(base, { title: "Anon", sourceBranch: "feature" }), 401);
  });

  test("list filters by state", async () => {
    const alice = await server.newUser("alice");
    const r = await setup(alice, "app");
    await git(r.dir, "checkout", "-q", "-b", "other");
    await commit(r.dir, { "other.txt": "o\n" }, "other");
    await git(r.dir, "push", "-q", r.remote, "other");
    expectStatus(await alice.api.post(r.base, { title: "Feature", sourceBranch: "feature" }), 200);
    expectStatus(await alice.api.post(r.base, { title: "Other", sourceBranch: "other" }), 200);
    expectStatus(await alice.api.patch(`${r.base}/2`, { state: "closed" }), 200);

    const titles = async (q: string) => (expectStatus(await alice.api.get(r.base + q), 200) as any[]).map((m) => m.title).sort();
    expect(await titles("")).toEqual(["Feature"]);
    expect(await titles("?state=open")).toEqual(["Feature"]);
    expect(await titles("?state=closed")).toEqual(["Other"]);
    expect(await titles("?state=merged")).toEqual([]);
    expect(await titles("?state=all")).toEqual(["Feature", "Other"]);
  });

  test("a private repo's merge requests are hidden from strangers", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const { base } = await setup(alice, "app");
    expectStatus(await alice.api.post(base, { title: "X", sourceBranch: "feature" }), 200);
    expectError(await bob.api.get(base), 404);
    expectError(await bob.api.get(`${base}/1`), 404);
    expectError(await alice.api.get(`${base}/99`), 404);
  });

  test("a push to the source branch updates headSha", async () => {
    const alice = await server.newUser("alice");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.post(r.base, { title: "X", sourceBranch: "feature" }), 200);
    await git(r.dir, "checkout", "-q", "feature");
    const next = await commit(r.dir, { "more.txt": "m\n" }, "more");
    await git(r.dir, "push", "-q", r.remote, "feature");
    await waitFor(async () => (await alice.api.get(`${r.base}/1`)).json?.headSha === next, { what: "new headSha" });
  });
});

describe("comments", () => {
  test("comments show on the merge request, readers may comment, anonymous callers may not", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const { base, repo } = await setup(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);
    expectStatus(await alice.api.post(base, { title: "X", sourceBranch: "feature" }), 200);

    expectStatus(await alice.api.post(`${base}/1/comments`, { body: "First" }), 200);
    expectStatus(await reader.api.post(`${base}/1/comments`, { body: "Looks good" }), 200);
    expectError(await server.anon.post(`${base}/1/comments`, { body: "anon" }), 401);
    expectError(await alice.api.post(`${base}/1/comments`, { body: "   " }), 400);

    const mr = expectStatus(await alice.api.get(`${base}/1`), 200);
    expect(mr.comments.map((c: any) => [c.author, c.body])).toEqual([
      [alice.username, "First"],
      [reader.username, "Looks good"],
    ]);
    expect(typeof mr.comments[0].createdAt).toBe("number");
  });
});

describe("merge", () => {
  test("merge makes a merge commit and can delete the source branch", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: bob.username, role: "write" }), 200);
    expectStatus(await alice.api.post(r.base, { title: "Add a line", sourceBranch: "feature" }), 200);

    const merged = expectStatus(await bob.api.post(`${r.base}/1/merge`, { deleteSource: true }), 200);
    expect(merged.state).toBe("merged");
    expect(merged.mergeable).toBeUndefined();

    await fetchMain(r.dir, r.remote);
    const parents = (await git(r.dir, "log", "-1", "--format=%P", "refs/remotes/o/main")).split(" ");
    expect(parents).toHaveLength(2);
    expect(parents[1]).toBe(r.head);
    expect(await git(r.dir, "log", "-1", "--format=%cn", "refs/remotes/o/main")).toBe(bob.username);
    expect(await git(r.dir, "branch", "-r")).not.toContain("o/feature");

    expect((expectStatus(await alice.api.get(`${r.base}?state=merged`), 200) as any[]).map((m) => m.number)).toEqual([1]);
    expectError(await alice.api.post(`${r.base}/1/merge`, {}), 400);
  });

  test("merge without deleteSource keeps the branch", async () => {
    const alice = await server.newUser("alice");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.post(r.base, { title: "Keep", sourceBranch: "feature" }), 200);
    expectStatus(await alice.api.post(`${r.base}/1/merge`, { deleteSource: false }), 200);
    await fetchMain(r.dir, r.remote);
    expect(await git(r.dir, "branch", "-r")).toContain("o/feature");
  });

  test("squash makes one commit authored by the merge request author", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const r = await pushedRepo(server, alice, "squash", { "a.txt": "a\n" });
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: bob.username, role: "write" }), 200);
    await git(r.dir, "checkout", "-q", "-b", "feat");
    await commit(r.dir, { "b.txt": "b\n" }, "add b");
    await commit(r.dir, { "c.txt": "c\n" }, "add c");
    await git(r.dir, "push", "-q", r.remote, "feat");
    const base = `/api/v1/repos/${r.repo.fullName}/merge_requests`;
    expectStatus(await bob.api.post(base, { title: "Add b and c", sourceBranch: "feat" }), 200);
    expectStatus(await alice.api.post(`${base}/1/merge`, { squash: true, deleteSource: true }), 200);

    await fetchMain(r.dir, r.remote);
    expect((await git(r.dir, "log", "-1", "--format=%P", "refs/remotes/o/main")).split(" ")).toHaveLength(1);
    expect(await git(r.dir, "log", "-1", "--format=%an|%cn", "refs/remotes/o/main")).toBe(`${bob.username}|${alice.username}`);
    const message = await git(r.dir, "log", "-1", "--format=%B", "refs/remotes/o/main");
    expect(message.startsWith("Add b and c (!1)")).toBe(true);
    expect(message).toContain("* add b");
    expect(message).toContain("* add c");
    expect(await git(r.dir, "ls-tree", "--name-only", "refs/remotes/o/main")).toBe("a.txt\nb.txt\nc.txt");
  });

  test("conflicting branches report conflict and refuse to merge", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "conflict", { "a.txt": "one\n" });
    for (const side of ["left", "right"]) {
      await git(r.dir, "checkout", "-q", "main");
      await git(r.dir, "checkout", "-q", "-b", side);
      await commit(r.dir, { "a.txt": `${side}\n` }, side);
      await git(r.dir, "push", "-q", r.remote, side);
    }
    const base = `/api/v1/repos/${r.repo.fullName}/merge_requests`;
    expectStatus(await alice.api.post(base, { title: "Left", sourceBranch: "left" }), 200);
    expectStatus(await alice.api.post(base, { title: "Right", sourceBranch: "right" }), 200);
    expectStatus(await alice.api.post(`${base}/1/merge`, {}), 200);

    expect(expectStatus(await alice.api.get(`${base}/2`), 200).mergeable).toBe("conflict");
    expectError(await alice.api.post(`${base}/2/merge`, {}), 409);
    expect(expectStatus(await alice.api.get(`${base}/2`), 200).state).toBe("open");
  });

  test("users without write access cannot merge", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);
    expectStatus(await alice.api.post(r.base, { title: "X", sourceBranch: "feature" }), 200);
    expectError(await reader.api.post(`${r.base}/1/merge`, {}), 403);
    expectError(await server.anon.post(`${r.base}/1/merge`, {}), 401);
    expect(expectStatus(await alice.api.get(`${r.base}/1`), 200).state).toBe("open");
  });

  test("a merge on the command line marks the merge request merged", async () => {
    const alice = await server.newUser("alice");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.post(r.base, { title: "X", sourceBranch: "feature" }), 200);
    await git(r.dir, "merge", "-q", "--no-ff", "-m", "merge feature", "feature");
    await git(r.dir, "push", "-q", r.remote, "main");
    await waitFor(async () => (await alice.api.get(`${r.base}/1`)).json?.state === "merged", { what: "merged state" });
  });

  test("a deleted source branch shows as noSource", async () => {
    const alice = await server.newUser("alice");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.post(r.base, { title: "X", sourceBranch: "feature" }), 200);
    await git(r.dir, "push", "-q", r.remote, "--delete", "feature");
    await waitFor(async () => (await alice.api.get(`${r.base}/1`)).json?.mergeable === "noSource", { what: "noSource" });
    expectError(await alice.api.post(`${r.base}/1/merge`, {}), 400);
  });
});

describe("close and reopen", () => {
  test("a closed merge request cannot merge until it is reopened", async () => {
    const alice = await server.newUser("alice");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.post(r.base, { title: "X", sourceBranch: "feature" }), 200);
    expect(expectStatus(await alice.api.patch(`${r.base}/1`, { state: "closed" }), 200).state).toBe("closed");
    expectError(await alice.api.post(`${r.base}/1/merge`, {}), 400);
    // The branches are free again, so a new merge request can take them.
    expectStatus(await alice.api.post(r.base, { title: "Y", sourceBranch: "feature" }), 200);
    // Reopening would make two open merge requests for the same branches.
    expectError(await alice.api.patch(`${r.base}/1`, { state: "open" }), 409);
    expectStatus(await alice.api.patch(`${r.base}/2`, { state: "closed" }), 200);
    expect(expectStatus(await alice.api.patch(`${r.base}/1`, { state: "open" }), 200).state).toBe("open");
    expectStatus(await alice.api.post(`${r.base}/1/merge`, {}), 200);
    expectError(await alice.api.patch(`${r.base}/1`, { state: "closed" }), 400);
  });

  test("title edits by the author work, by readers do not", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const r = await setup(alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);
    expectStatus(await alice.api.post(r.base, { title: "Old", sourceBranch: "feature" }), 200);
    expect(expectStatus(await alice.api.patch(`${r.base}/1`, { title: "New" }), 200).title).toBe("New");
    expectError(await reader.api.patch(`${r.base}/1`, { state: "closed" }), 403);
  });
});

