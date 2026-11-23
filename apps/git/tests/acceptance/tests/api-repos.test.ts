import { describe, expect, test } from "vitest";
import { client, expectError, expectStatus } from "../harness/api";
import { commit, createRepo, git, pushedRepo } from "../harness/git";
import { useServer } from "../harness/server";

const server = useServer();

describe("user", () => {
  test("GET /api/v1/user names the token's user", async () => {
    const alice = await server.newUser("alice");
    expect(expectStatus(await alice.api.get("/api/v1/user"), 200)).toEqual({ username: alice.username, isAdmin: false });
    expect(expectStatus(await server.admin.api.get("/api/v1/user"), 200)).toMatchObject({ username: server.admin.username, isAdmin: true });
  });

  test("no token or a wrong token gives 401", async () => {
    expectError(await server.anon.get("/api/v1/user"), 401);
    expectError(await client(server.url, "pgt_wrong").get("/api/v1/user"), 401);
    expectError(await client(server.url, "pgt_wrong").get("/api/v1/repos"), 401);
  });
});

describe("repositories", () => {
  test("create returns the repo object and defaults to the caller's namespace", async () => {
    const alice = await server.newUser("alice");
    const repo = expectStatus(await alice.api.post("/api/v1/repos", { name: "shop", description: "The shop", isPrivate: true }), 200);
    expect(repo).toMatchObject({
      namespace: alice.username,
      name: "shop",
      fullName: `${alice.username}/shop`,
      description: "The shop",
      isPrivate: true,
      defaultBranch: "main",
      webUrl: `${server.url}/${alice.username}/shop`,
      cloneHttp: `${server.url}/${alice.username}/shop.git`,
      cloneSsh: `ssh://git@127.0.0.1:${server.sshPort}/${alice.username}/shop.git`,
    });
    expect(expectStatus(await alice.api.get(`/api/v1/repos/${alice.username}/shop`), 200)).toEqual(repo);
  });

  test("create refuses bad names, duplicates, other people's namespaces and anonymous callers", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    await createRepo(alice, "taken");
    expectError(await alice.api.post("/api/v1/repos", { name: "taken" }), 409);
    expectError(await alice.api.post("/api/v1/repos", { name: "has space" }), 400);
    expectError(await alice.api.post("/api/v1/repos", { name: "ends.git" }), 400);
    expectError(await alice.api.post("/api/v1/repos", { name: "" }), 400);
    expectError(await alice.api.post("/api/v1/repos", { name: "x", namespace: bob.username }), 403);
    expectError(await alice.api.post("/api/v1/repos", { name: "x", namespace: "no-such-space" }), 404);
    expectError(await server.anon.post("/api/v1/repos", { name: "x" }), 401);
    // An admin may create a repo in anyone's namespace.
    const made = expectStatus(await server.admin.api.post("/api/v1/repos", { name: "from-admin", namespace: bob.username }), 200);
    expect(made.fullName).toBe(`${bob.username}/from-admin`);
  });

  test("list shows own and shared repos, not other people's public repos", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    await createRepo(alice, "mine");
    await createRepo(bob, "bobs-public", { isPrivate: false });
    await createRepo(bob, "bobs-shared");
    expectStatus(await bob.api.put(`/api/v1/repos/${bob.username}/bobs-shared/collaborators`, { username: alice.username, role: "read" }), 200);

    const names = (expectStatus(await alice.api.get("/api/v1/repos"), 200) as any[]).map((r) => r.fullName).sort();
    expect(names).toEqual([`${alice.username}/mine`, `${bob.username}/bobs-shared`].sort());
  });

  test("a private repo looks missing to others, a public one is readable without login", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    await createRepo(alice, "hidden");
    await createRepo(alice, "shown", { isPrivate: false });
    expectError(await bob.api.get(`/api/v1/repos/${alice.username}/hidden`), 404);
    expectError(await server.anon.get(`/api/v1/repos/${alice.username}/hidden`), 404);
    expectError(await bob.api.get(`/api/v1/repos/${alice.username}/never-made`), 404);
    expect(expectStatus(await server.anon.get(`/api/v1/repos/${alice.username}/shown`), 200).isPrivate).toBe(false);
    // An admin reads every repo.
    expectStatus(await server.admin.api.get(`/api/v1/repos/${alice.username}/hidden`), 200);
  });
});

describe("contents", () => {
  test("returns a file as text/plain at the default branch, a branch, a tag or a commit", async () => {
    const alice = await server.newUser("alice");
    const { repo, dir, remote, sha } = await pushedRepo(server, alice, "files", { "README.md": "# v1\n", "src/lib/a.ts": "export const a = 1;\n" });
    await git(dir, "tag", "v1");
    await git(dir, "checkout", "-q", "-b", "feature/two");
    await commit(dir, { "README.md": "# v2\n" }, "v2");
    await git(dir, "push", "-q", remote, "feature/two", "v1");

    const base = `/api/v1/repos/${repo.fullName}/contents`;
    const main = await alice.api.get(`${base}/README.md`);
    expect(main.status).toBe(200);
    expect(main.headers.get("content-type")).toContain("text/plain");
    expect(main.text).toBe("# v1\n");
    expect((await alice.api.get(`${base}/README.md?ref=feature/two`)).text).toBe("# v2\n");
    expect((await alice.api.get(`${base}/README.md?ref=v1`)).text).toBe("# v1\n");
    expect((await alice.api.get(`${base}/README.md?ref=${sha}`)).text).toBe("# v1\n");
    expect((await alice.api.get(`${base}/src/lib/a.ts`)).text).toBe("export const a = 1;\n");
  });

  test("missing files and refs give 404, a private repo gives 404 without access", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const { repo } = await pushedRepo(server, alice, "files");
    const base = `/api/v1/repos/${repo.fullName}/contents`;
    expectError(await alice.api.get(`${base}/nope.txt`), 404);
    expect((await alice.api.get(`${base}/README.md?ref=no-such-branch`)).status).toBe(404);
    expectError(await bob.api.get(`${base}/README.md`), 404);
    expectError(await server.anon.get(`${base}/README.md`), 404);
  });
});
