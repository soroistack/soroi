import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, git, gitWith, localRepo, remoteOf, tryGit, workDir } from "../harness/git";
import { startForge, type Forge } from "../harness/fake-forge";
import { useServer, type User } from "../harness/server";
import { sleep } from "../harness/wait";

// A linked repo keeps its code on GitHub. This file drives a fake GitHub whose originals live on the same
// PlainGit server, under the user acme.
let gh: Forge;
beforeAll(async () => {
  gh = await startForge("github", server);
  gh.addUser("alice-gh", "gh-alice-token");
  gh.addUser("reader-gh", "gh-reader-token");
});
afterAll(async () => {
  await gh?.close();
});

const server = useServer(() => ({ flags: ["--github-api-url", gh.apiUrl] }));

let acme: User;
let alice: User;
let path = "";
let originUrl = "";
let integrationId = 0;
let linked = "";

beforeAll(async () => {
  acme = await server.newUser("acme");
  alice = await server.newUser("alice");
  const origin = expectStatus(await acme.api.post("/api/v1/repos", { name: "api", isPrivate: true }), 200);
  path = origin.fullName;
  originUrl = remoteOf(server, acme, path);
  const { dir } = await localRepo(server, { "README.md": "# API\n", "app.txt": "one\ntwo\nthree\n" });
  await git(dir, "push", "-q", originUrl, "main");
  await git(dir, "checkout", "-q", "-b", "feature");
  await commit(dir, { "feature.txt": "feature\n" }, "Add the feature");
  await git(dir, "push", "-q", originUrl, "feature");
  gh.addRepo(acme, path, { "alice-gh": 5, "reader-gh": 1 });
});

async function heads(url: string) {
  const out = await git(workDir(server), "ls-remote", "--heads", url);
  return out.split("\n").filter(Boolean).sort().join("\n");
}

async function head(url: string, branch: string) {
  const out = await git(workDir(server), "ls-remote", url, `refs/heads/${branch}`);
  return out.split("\t")[0] ?? "";
}

// A file as PlainGit has it. It reads the local copy and never fetches from the original.
async function file(user: User, name: string, ref: string) {
  const res = await user.api.get(`/api/v1/repos/${user.username}/${name}/contents/${name === "api" ? "app.txt" : "README.md"}?ref=${ref}`);
  return res.status === 200 ? res.text : null;
}

// Every file under the folder, without the database and the web app binary.
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "web") out.push(...filesUnder(p));
    } else if (!name.startsWith("plaingit.sqlite")) out.push(p);
  }
  return out;
}

describe("linking", () => {
  test("link a repository from a connected GitHub account", async () => {
    const connected = expectStatus(await alice.api.post("/api/v1/user/integrations", { provider: "github", token: "gh-alice-token" }), 200);
    expect(connected).toMatchObject({ provider: "github", login: "alice-gh" });
    expect(JSON.stringify(connected)).not.toContain("gh-alice-token");
    integrationId = connected.id;
    expect(expectStatus(await alice.api.get("/api/v1/user/integrations"), 200)).toEqual([connected]);

    const cloneUrl = `${gh.url}/${path}.git`;
    expectError(await alice.api.post("/api/v1/repos/import", { url: cloneUrl, link: true, name: "nolink" }), 400);
    const repo = expectStatus(await alice.api.post("/api/v1/repos/import", { url: cloneUrl, link: true, integrationId, name: "api" }), 200);
    expect(repo.linked).toEqual({ provider: "github", path, webUrl: `${gh.url}/${path}` });
    expect(repo.defaultBranch).toBe("main");
    linked = remoteOf(server, alice, repo.fullName);
    expect(await heads(linked)).toBe(await heads(originUrl));
  });

  test("another user cannot link through someone else's account", async () => {
    const bob = await server.newUser("bob");
    const res = await bob.api.post("/api/v1/repos/import", { url: `${gh.url}/${path}.git`, link: true, integrationId, name: "borrowed" });
    expectError(res, 404);
    expectError(await bob.api.get(`/api/v1/repos/${bob.username}/borrowed`), 404);
  });

  test("a read fetches new commits from the original once the copy is older than 15 seconds", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", originUrl, ".");
    const next = await commit(dir, { "app.txt": "one\ntwo\nthree\nfour\n" }, "Four");
    await git(dir, "push", "-q", originUrl, "main");
    await sleep(16_000);
    expect(await head(linked, "main")).toBe(next);
    expect(await file(alice, "api", "main")).toBe("one\ntwo\nthree\nfour\n");
  });
});

describe("push through", () => {
  test("a push over HTTP lands on the original before PlainGit takes it", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    const next = await commit(dir, { "app.txt": "one\ntwo\nthree\nfour\nfive\n" }, "Five");
    await git(dir, "push", "-q", "origin", "main");
    expect(await head(originUrl, "main")).toBe(next);
    expect(await file(alice, "api", "main")).toContain("five");

    await git(dir, "checkout", "-q", "-b", "topic");
    const topic = await commit(dir, { "topic.txt": "topic\n" }, "Add the topic");
    const res = await tryGit(dir, ["push", "origin", "topic"]);
    expect(res.code, res.output).toBe(0);
    expect(await head(originUrl, "topic")).toBe(topic);
    expect(await head(linked, "topic")).toBe(topic);
  });

  test("a push over SSH lands on the original", async () => {
    const keyDir = workDir(server, "key");
    const key = join(keyDir, "id_ed25519");
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "acceptance", "-f", key]);
    expectStatus(await alice.api.post("/api/v1/user/keys", { name: "laptop", publicKey: readFileSync(`${key}.pub`, "utf8") }), 200);
    const ssh = `ssh://git@127.0.0.1:${server.sshPort}/${alice.username}/api.git`;
    const dir = workDir(server);
    await gitWith({ sshKey: key }, dir, "clone", "-q", ssh, ".");
    await git(dir, "checkout", "-q", "-b", "over-ssh");
    const next = await commit(dir, { "ssh.txt": "ssh\n" }, "Over SSH");
    await gitWith({ sshKey: key }, dir, "push", "-q", "origin", "over-ssh");
    expect(await head(originUrl, "over-ssh")).toBe(next);
    expect(await head(linked, "over-ssh")).toBe(next);
  });

  test("a push the original rejects is rejected with its message and changes nothing", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    // A sync now keeps PlainGit from fetching again during this test.
    expectStatus(await alice.api.post(`/api/v1/repos/${alice.username}/api/sync`), 200);
    const before = await head(originUrl, "main");
    const plainBefore = await file(alice, "api", "main");

    // Someone pushes to the original directly, so PlainGit's copy is behind for a few seconds.
    const other = workDir(server);
    await git(other, "clone", "-q", originUrl, ".");
    const theirs = await commit(other, { "theirs.txt": "theirs\n" }, "Theirs");
    await git(other, "push", "-q", originUrl, "main");

    await commit(dir, { "app.txt": "changed\n" }, "Mine");
    const res = await tryGit(dir, ["push", "origin", "main"]);
    expect(res.code).not.toBe(0);
    expect(res.output).toContain("remote: GitHub rejected the push");
    expect(res.output).toMatch(/fetch first|non-fast-forward|rejected/);
    expect(await head(originUrl, "main")).toBe(theirs);
    expect(theirs).not.toBe(before);
    expect(await file(alice, "api", "main")).toBe(plainBefore);
  });

  test("a protected branch on the original rejects the push", async () => {
    gh.repo(path).protectedBranches.add("release");
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    await git(dir, "checkout", "-q", "-b", "release");
    await commit(dir, { "release.txt": "1.0\n" }, "Release");
    const res = await tryGit(dir, ["push", "origin", "release"]);
    expect(res.code).not.toBe(0);
    expect(res.output).toContain("GH006: Protected branch update failed");
    expect(await head(originUrl, "release")).toBe("");
    expect(await file(alice, "api", "release")).toBeNull();
  });

  test("the token never appears in the repo config, hooks, logs or URLs", async () => {
    for (const f of filesUnder(server.dataDir)) {
      expect(readFileSync(f).includes("gh-alice-token"), f).toBe(false);
    }
    expect(readFileSync(server.logFile, "utf8")).not.toContain("gh-alice-token");
    for (const r of gh.requests) expect(r.path).not.toContain("gh-alice-token");
    // git sent the token only in the Authorization header.
    expect(gh.requests.some((r) => r.path.includes("git-receive-pack") && r.authorization.startsWith("Basic "))).toBe(true);
  });
});

describe("pull requests", () => {
  let number = 0;
  const mrs = () => `/api/v1/repos/${alice.username}/api/merge_requests`;

  test("create from a pushed branch, list, view and comment", async () => {
    const created = expectStatus(await alice.api.post(mrs(), { title: "Add the topic", description: "Please review", sourceBranch: "topic" }), 200);
    number = created.number;
    expect(created).toMatchObject({ title: "Add the topic", state: "open", sourceBranch: "topic", targetBranch: "main", author: "alice-gh" });
    expect(created.external).toEqual({ provider: "github", number, url: `${gh.url}/${path}/pull/${number}` });
    expect(created.webUrl).toBe(`${server.url}/${alice.username}/api/merge_requests/${number}`);

    const list = expectStatus(await alice.api.get(mrs()), 200);
    expect(list.map((m: any) => m.number)).toContain(number);
    expect(list.find((m: any) => m.number === number).external.provider).toBe("github");

    expectStatus(await alice.api.post(`${mrs()}/${number}/comments`, { body: "Looks good" }), 200);
    gh.addLineComment(path, number, { login: "reader-gh", body: "Typo here", file: "topic.txt", line: 1 });
    const one = expectStatus(await alice.api.get(`${mrs()}/${number}`), 200);
    expect(one.mergeable).toBe("ok");
    expect(one.comments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ author: "alice-gh", body: "Looks good" }),
        expect.objectContaining({ author: "reader-gh", body: "Typo here", path: "topic.txt", line: 1 }),
      ]),
    );
  });

  test("close, reopen, then squash and delete the source branch", async () => {
    expect(expectStatus(await alice.api.patch(`${mrs()}/${number}`, { state: "closed" }), 200).state).toBe("closed");
    expect(expectStatus(await alice.api.get(`${mrs()}?state=closed`), 200).map((m: any) => m.number)).toContain(number);
    expect(expectStatus(await alice.api.patch(`${mrs()}/${number}`, { state: "open" }), 200).state).toBe("open");

    const merged = expectStatus(await alice.api.post(`${mrs()}/${number}/merge`, { squash: true, deleteSource: true }), 200);
    expect(merged).toMatchObject({ state: "merged", mergedBy: "alice-gh" });
    expect(await head(originUrl, "topic")).toBe("");
    // PlainGit fetched after the merge, so its copy has the squashed commit at once.
    const main = await head(originUrl, "main");
    expect(await git(workDir(server), "ls-remote", linked, "refs/heads/main")).toContain(main);
    expect((await alice.api.get(`/api/v1/repos/${alice.username}/api/contents/topic.txt?ref=main`)).text).toBe("topic\n");
  });

  test("a merge commit keeps both parents", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    await git(dir, "checkout", "-q", "-b", "second");
    await commit(dir, { "second.txt": "second\n" }, "Second");
    await git(dir, "push", "-q", "origin", "second");
    const mr = expectStatus(await alice.api.post(mrs(), { title: "Second", sourceBranch: "second", targetBranch: "main" }), 200);
    expectStatus(await alice.api.post(`${mrs()}/${mr.number}/merge`, { squash: false }), 200);
    const check = workDir(server);
    await git(check, "clone", "-q", originUrl, ".");
    expect((await git(check, "rev-list", "--parents", "-n", "1", "HEAD")).split(" ")).toHaveLength(3);
    expect(await head(originUrl, "second")).not.toBe("");
  });

  test("the provider's refusals come back as readable messages", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", linked, ".");
    await git(dir, "checkout", "-q", "-b", "clash");
    await commit(dir, { "app.txt": "clash\n" }, "Clash");
    await git(dir, "push", "-q", "origin", "clash");
    await git(dir, "checkout", "-q", "main");
    await commit(dir, { "app.txt": "main side\n" }, "Main side");
    await git(dir, "push", "-q", "origin", "main");
    const mr = expectStatus(await alice.api.post(mrs(), { title: "Clash", sourceBranch: "clash", targetBranch: "main" }), 200);
    expect(expectStatus(await alice.api.get(`${mrs()}/${mr.number}`), 200).mergeable).toBe("conflict");
    expect(expectError(await alice.api.post(`${mrs()}/${mr.number}/merge`, {}), 409)).toBe("GitHub: Pull Request is not mergeable");

    // bob can write in PlainGit, and his own GitHub account can only read. PlainGit acts as bob's account.
    const bob = await server.newUser("bob");
    expectStatus(await alice.api.put(`/api/v1/repos/${alice.username}/api/collaborators`, { username: bob.username, role: "write" }), 200);
    expectStatus(await bob.api.post("/api/v1/user/integrations", { provider: "github", token: "gh-reader-token" }), 200);
    expectStatus(await bob.api.post(`${mrs()}/${mr.number}/comments`, { body: "From bob" }), 200);
    const comments = expectStatus(await alice.api.get(`${mrs()}/${mr.number}`), 200).comments;
    expect(comments).toEqual(expect.arrayContaining([expect.objectContaining({ author: "reader-gh", body: "From bob" })]));
    expect(expectError(await bob.api.patch(`${mrs()}/${mr.number}`, { state: "closed" }), 403)).toBe("GitHub: Must have push access to repository");
  });

  test("PlainGit's own permissions still apply", async () => {
    const carol = await server.newUser("carol");
    expectStatus(await alice.api.put(`/api/v1/repos/${alice.username}/api/collaborators`, { username: carol.username, role: "read" }), 200);
    const dir = workDir(server);
    const url = remoteOf(server, carol, `${alice.username}/api`);
    await git(dir, "clone", "-q", url, ".");
    await commit(dir, { "carol.txt": "carol\n" }, "Carol");
    const push = await tryGit(dir, ["push", url, "HEAD:refs/heads/carol"]);
    expect(push.code).not.toBe(0);
    expect(await head(originUrl, "carol")).toBe("");
    const open = expectStatus(await carol.api.get(mrs()), 200);
    expect(open.length).toBeGreaterThan(0);
    expectError(await carol.api.post(`${mrs()}/${open[0].number}/merge`, {}), 403);
    expectError(await carol.api.post(mrs(), { title: "Nope", sourceBranch: "second", targetBranch: "main" }), 403);
  });
});
