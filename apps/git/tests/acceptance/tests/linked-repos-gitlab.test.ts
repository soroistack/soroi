import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, git, localRepo, remoteOf, tryGit, workDir } from "../harness/git";
import { startForge, type Forge } from "../harness/fake-forge";
import { useServer, type User } from "../harness/server";

// A linked repo on a self-hosted GitLab. The originals live on the same PlainGit server, under the user group.
let lab: Forge;
beforeAll(async () => {
  lab = await startForge("gitlab", server);
  lab.addUser("alice-lab", "glpat-alice");
  lab.addUser("dev-lab", "glpat-dev");
});
afterAll(async () => {
  await lab?.close();
});

const server = useServer();

let group: User;
let alice: User;
let path = "";
let originUrl = "";
let linked = "";

beforeAll(async () => {
  group = await server.newUser("group");
  alice = await server.newUser("alice");
  path = expectStatus(await group.api.post("/api/v1/repos", { name: "svc", isPrivate: true }), 200).fullName;
  originUrl = remoteOf(server, group, path);
  const { dir } = await localRepo(server, { "README.md": "# Service\n" });
  await git(dir, "push", "-q", originUrl, "main");
  lab.addRepo(group, path, { "alice-lab": 40, "dev-lab": 30 });
});

async function head(url: string, branch: string) {
  const out = await git(workDir(server), "ls-remote", url, `refs/heads/${branch}`);
  return out.split("\t")[0] ?? "";
}

const mrs = () => `/api/v1/repos/${alice.username}/svc/merge_requests`;

describe("linked GitLab repository", () => {
  test("link through a connected GitLab account and push through to it", async () => {
    const connected = expectStatus(await alice.api.post("/api/v1/user/integrations", { provider: "gitlab", baseUrl: lab.url, token: "glpat-alice" }), 200);
    expect(connected).toMatchObject({ provider: "gitlab", baseUrl: lab.url, login: "alice-lab" });
    const repo = expectStatus(
      await alice.api.post("/api/v1/repos/import", { url: `${lab.url}/${path}.git`, link: true, integrationId: connected.id, name: "svc" }),
      200,
    );
    expect(repo.linked).toEqual({ provider: "gitlab", path, webUrl: `${lab.url}/${path}` });
    linked = remoteOf(server, alice, repo.fullName);

    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    await git(dir, "checkout", "-q", "-b", "feature");
    const sha = await commit(dir, { "feature.txt": "feature\n" }, "Add the feature");
    await git(dir, "push", "-q", "origin", "feature");
    expect(await head(originUrl, "feature")).toBe(sha);
  });

  test("a protected branch rejects the push with GitLab's message", async () => {
    lab.repo(path).protectedBranches.add("main");
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    const before = await head(originUrl, "main");
    await commit(dir, { "README.md": "# Changed\n" }, "Change main");
    const res = await tryGit(dir, ["push", "origin", "main"]);
    expect(res.code).not.toBe(0);
    expect(res.output).toContain("remote: GitLab rejected the push");
    expect(res.output).toContain("You are not allowed to push code to protected branches on this project.");
    expect(await head(originUrl, "main")).toBe(before);
    expect(await head(linked, "main")).toBe(before);
    lab.repo(path).protectedBranches.delete("main");
  });

  test("merge requests: create, list, comment, close, reopen and merge", async () => {
    const created = expectStatus(await alice.api.post(mrs(), { title: "Add the feature", sourceBranch: "feature", targetBranch: "main" }), 200);
    const n = created.number;
    expect(created).toMatchObject({ state: "open", author: "alice-lab" });
    expect(created.external).toEqual({ provider: "gitlab", number: n, url: `${lab.url}/${path}/-/merge_requests/${n}` });
    expect(expectStatus(await alice.api.get(`${mrs()}?state=all`), 200).map((m: any) => m.number)).toContain(n);

    expectStatus(await alice.api.post(`${mrs()}/${n}/comments`, { body: "Ship it" }), 200);
    const one = expectStatus(await alice.api.get(`${mrs()}/${n}`), 200);
    // GitLab's system notes, like "added 1 commit", are left out.
    expect(one.comments.map((c: any) => c.body)).toEqual(["Ship it"]);

    expect(expectStatus(await alice.api.patch(`${mrs()}/${n}`, { state: "closed" }), 200).state).toBe("closed");
    expect(expectStatus(await alice.api.patch(`${mrs()}/${n}`, { state: "open" }), 200).state).toBe("open");

    const merged = expectStatus(await alice.api.post(`${mrs()}/${n}/merge`, { squash: true, deleteSource: true }), 200);
    expect(merged.state).toBe("merged");
    expect(await head(originUrl, "feature")).toBe("");
    expect((await alice.api.get(`/api/v1/repos/${alice.username}/svc/contents/feature.txt?ref=main`)).text).toBe("feature\n");
  });

  test("a merge request that cannot merge says why", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    await git(dir, "checkout", "-q", "-b", "clash");
    await commit(dir, { "README.md": "# Clash\n" }, "Clash");
    await git(dir, "push", "-q", "origin", "clash");
    await git(dir, "checkout", "-q", "main");
    await commit(dir, { "README.md": "# Main\n" }, "Main");
    await git(dir, "push", "-q", "origin", "main");
    const mr = expectStatus(await alice.api.post(mrs(), { title: "Clash", sourceBranch: "clash", targetBranch: "main" }), 200);
    expect(expectStatus(await alice.api.get(`${mrs()}/${mr.number}`), 200).mergeable).toBe("conflict");
    expect(expectError(await alice.api.post(`${mrs()}/${mr.number}/merge`, {}), 409)).toBe("GitLab: Branch cannot be merged");
  });
});
