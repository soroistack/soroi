import { describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer } from "../harness/server";

const server = useServer();

describe("Checks API", () => {
  test("CI reports statuses with a token of a user with write access, one per context", async () => {
    const alice = await server.newUser("alice");
    const ci = await server.newUser("ci");
    const reader = await server.newUser("reader");
    const r = await pushedRepo(server, alice, "app");
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: ci.username, role: "write" }), 200);
    expectStatus(await alice.api.put(`/api/v1/repos/${r.repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);
    const path = `/api/v1/repos/${r.repo.fullName}/statuses/${r.sha}`;

    expectError(await server.anon.post(path, { state: "success" }), 401);
    expectError(await reader.api.post(path, { state: "success", context: "ci/test" }), 403);

    const set = expectStatus(await ci.api.post(path, { state: "pending", context: "ci/test", description: "Running", target_url: "https://ci.example.test/run/1" }), 200);
    expect(set).toMatchObject({ context: "ci/test", state: "pending", description: "Running", target_url: "https://ci.example.test/run/1" });
    expect(expectStatus(await alice.api.get(path), 200).state).toBe("pending");

    expectStatus(await ci.api.post(path, { state: "success", context: "ci/test", description: "42 tests passed" }), 200);
    expectStatus(await ci.api.post(path, { state: "success", context: "ci/lint" }), 200);
    let got = expectStatus(await reader.api.get(path), 200);
    expect(got.state).toBe("success");
    expect(got.statuses.map((s: any) => [s.context, s.state])).toEqual([
      ["ci/lint", "success"],
      ["ci/test", "success"],
    ]);

    // Any failure wins.
    expectStatus(await ci.api.post(path, { state: "failure", context: "ci/lint" }), 200);
    got = expectStatus(await alice.api.get(path), 200);
    expect(got.state).toBe("failure");
    expect(got.statuses).toHaveLength(2);
    expectStatus(await ci.api.post(path, { state: "error", context: "ci/lint" }), 200);
    expect(expectStatus(await alice.api.get(path), 200).state).toBe("failure");
  });

  test("bad input is refused", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "app");
    const path = `/api/v1/repos/${r.repo.fullName}/statuses/${r.sha}`;
    expectError(await alice.api.post(path, { state: "great" }), 400);
    expectError(await alice.api.post(`/api/v1/repos/${r.repo.fullName}/statuses/abc123`, { state: "success" }), 400);
    expectError(await alice.api.post(path, { state: "success", target_url: "javascript:alert(1)" }), 400);
    expectError(await alice.api.post(path, { state: "success", context: "x".repeat(101) }), 400);
    // Without a context the status is called "default".
    expect(expectStatus(await alice.api.post(path, { state: "success" }), 200).context).toBe("default");
  });

  test("statuses of a private repo are hidden, of a public repo readable without login", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const priv = await pushedRepo(server, alice, "priv");
    const pub = await pushedRepo(server, alice, "pub", undefined, { isPrivate: false });
    expectStatus(await alice.api.post(`/api/v1/repos/${pub.repo.fullName}/statuses/${pub.sha}`, { state: "success", context: "ci" }), 200);
    expectError(await bob.api.get(`/api/v1/repos/${priv.repo.fullName}/statuses/${priv.sha}`), 404);
    expectError(await bob.api.post(`/api/v1/repos/${priv.repo.fullName}/statuses/${priv.sha}`, { state: "success" }), 404);
    expect(expectStatus(await server.anon.get(`/api/v1/repos/${pub.repo.fullName}/statuses/${pub.sha}`), 200).state).toBe("success");
    // No statuses means an empty state.
    expect(expectStatus(await alice.api.get(`/api/v1/repos/${priv.repo.fullName}/statuses/${priv.sha}`), 200)).toEqual({ state: "", statuses: [] });
  });

  test("a merge request's checkState follows the statuses of its head commit", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "app");
    await git(r.dir, "checkout", "-q", "-b", "feature");
    const head = await commit(r.dir, { "f.txt": "f\n" }, "feature");
    await git(r.dir, "push", "-q", r.remote, "feature");
    const base = `/api/v1/repos/${r.repo.fullName}`;
    expectStatus(await alice.api.post(`${base}/merge_requests`, { title: "F", sourceBranch: "feature" }), 200);
    expect(expectStatus(await alice.api.get(`${base}/merge_requests/1`), 200).checkState).toBe("");

    expectStatus(await alice.api.post(`${base}/statuses/${head}`, { state: "failure", context: "ci/test" }), 200);
    expect(expectStatus(await alice.api.get(`${base}/merge_requests/1`), 200).checkState).toBe("failure");
    expectStatus(await alice.api.post(`${base}/statuses/${head}`, { state: "success", context: "ci/test" }), 200);
    expect(expectStatus(await alice.api.get(`${base}/merge_requests/1`), 200).checkState).toBe("success");
    expect((expectStatus(await alice.api.get(`${base}/merge_requests`), 200) as any[])[0].checkState).toBe("success");
  });
});
